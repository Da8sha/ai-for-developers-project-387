import { test, expect, type Page } from "@playwright/test";

function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

interface CreatedEventType {
  title: string;
  slug: string;
  durationMinutes: number;
  id: string;
}

/** Владелец создаёт тип встречи через UI; возвращает данные созданной карточки. */
async function createEventTypeAsOwner(
  page: Page,
  suffix: string,
): Promise<CreatedEventType> {
  const title = `E2E Call ${suffix}`;
  const slug = `e2e-call-${suffix}`;
  const durationMinutes = 30;

  await page.goto("/");
  await page.locator("#owner-cta").click();
  await expect(page.locator("#owner-section")).not.toHaveClass(/hidden/);

  await page.locator("#owner-title").fill(title);
  // slug вручную после title — автогенерация из title не должна его перезаписать
  await page.locator("#owner-slug").fill(slug);
  await page.locator("#owner-description").fill("Playwright E2E scenario");
  await page.locator("#owner-duration").fill(String(durationMinutes));
  await page.locator("#owner-submit").click();

  await expect(page.locator("#owner-form-success")).not.toHaveClass(/hidden/);
  await expect(page.locator("#owner-form-success")).toContainText("Создано");

  const card = page
    .locator("#owner-list .owner-card")
    .filter({ hasText: slug });
  await expect(card).toBeVisible();
  await expect(card).toContainText(title);

  // id созданного типа — тег в карточке владельца (main.ts рендерит id туда)
  const idText = await card.locator(".tag").nth(2).innerText();
  return { title, slug, durationMinutes, id: idText.trim() };
}

/**
 * Детерминированный Europe/Moscow для слотов. #timezone лежит в скрытой
 * секции бронирования, поэтому selectOption до выбора слота недоступен —
 * ставим значение напрямую, change перерендерит слоты в выбранной TZ.
 */
async function forceMoscowTimezone(page: Page): Promise<void> {
  await page.evaluate(() => {
    const el = document.getElementById("timezone") as HTMLSelectElement;
    el.value = "Europe/Moscow";
    el.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

interface GuestBooking {
  bookingId: string;
  eventTypeId: string;
  slotText: string;
  name: string;
  email: string;
}

/** Гость: каталог → тип по slug → первый слот → форма → подтверждение. */
async function bookAsGuest(
  page: Page,
  et: { title: string; slug: string },
  guest: { name: string; email: string },
): Promise<GuestBooking> {
  await page.goto("/");

  const card = page.locator(`#event-types .event-card[data-slug="${et.slug}"]`);
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card).toContainText(et.title);
  await card.click();
  await forceMoscowTimezone(page);

  await expect(page.locator("#availability-section")).not.toHaveClass(/hidden/);
  const slot = page.locator("#time-slots .slot").first();
  await expect(slot).toBeVisible({ timeout: 10_000 });
  const slotText = (await slot.innerText()).trim();
  await slot.click();

  await expect(page.locator("#booking-section")).not.toHaveClass(/hidden/);
  await page.locator("#name").fill(guest.name);
  await page.locator("#email").fill(guest.email);
  // Диагностический канал теста: ответ API перехватываем, но не из UI —
  // пользовательское подтверждение (§5.2) не должно содержать JSON/id.
  const responsePromise = page.waitForResponse(
    (r) =>
      r.url().includes("/public/bookings") && r.request().method() === "POST",
  );
  await page.locator("#booking-form button[type=submit]").click();
  const parsed = (await (await responsePromise).json()) as {
    id: string;
    eventTypeId: string;
    timezone: string;
    status: string;
  };
  expect(parsed.timezone).toBe("Europe/Moscow");
  expect(parsed.status).toBe("confirmed");

  const result = page.locator("#booking-result");
  await expect(result).not.toHaveClass(/hidden/, { timeout: 10_000 });
  await expect(result).toContainText("Бронирование подтверждено");
  await expect(result).toContainText(guest.name);
  await expect(result).toContainText(et.title);
  await expect(result).toContainText(slotText.split(", ").pop() ?? slotText);
  await expect(result).toContainText("Подтверждено");
  // §5.2: технический JSON и служебные поля не должны попадать в UI.
  await expect(result.locator("pre")).toHaveCount(0);
  await expect(result).not.toContainText(parsed.id);
  await expect(result).not.toContainText("Europe/Moscow");
  await expect(result).not.toContainText(guest.email);

  return {
    bookingId: parsed.id,
    eventTypeId: parsed.eventTypeId,
    slotText,
    name: guest.name,
    email: guest.email,
  };
}

test.describe("полный сценарий бронирования без подмены API", () => {
  // Все типы принадлежат одному owner_1, а пересечение слотов проверяется
  // по владельцу глобально (server/store.ts hasOverlap): параллельные
  // сценарии бронируют одни и те же первые слоты и получают честный 409.
  test.describe.configure({ mode: "serial" });
  test("владелец создаёт тип, гость бронирует, владелец видит запись", async ({
    page,
  }) => {
    const suffix = uniqueSuffix();
    const et = await createEventTypeAsOwner(page, suffix);
    const guest = {
      name: "Playwright Guest",
      email: `guest-${suffix}@example.com`,
    };

    const booking = await bookAsGuest(page, et, guest);
    expect(booking.eventTypeId).toBe(et.id);
    await page.screenshot({ path: "test-results/main-booking-done.png" });

    // владелец открывает список бронирований на той же странице
    await page.locator("#owner-cta").click();
    await expect(page.locator("#owner-section")).toHaveClass(/hidden/);
    await page.locator("#owner-cta").click();
    await expect(page.locator("#owner-section")).not.toHaveClass(/hidden/);

    const bookingCard = page
      .locator("#owner-bookings-list .owner-card")
      .filter({ hasText: booking.bookingId });
    await expect(bookingCard).toBeVisible({ timeout: 10_000 });
    await expect(bookingCard).toContainText(`${guest.name} (${guest.email})`);
    // формат слота у владельца захардкожен в Europe/Moscow — как у гостя
    await expect(bookingCard).toContainText(booking.slotText);
    await expect(bookingCard).toContainText("Europe/Moscow");
    await expect(bookingCard).toContainText("confirmed");
    await expect(bookingCard).toContainText(et.id);
    await page.screenshot({ path: "test-results/main-owner-list.png" });
  });

  test("конфликт двух гостей: второй получает 409, бронирование одно", async ({
    browser,
  }) => {
    const suffix = uniqueSuffix();
    const ownerContext = await browser.newContext();
    const ownerPage = await ownerContext.newPage();
    const et = await createEventTypeAsOwner(ownerPage, suffix);

    const guest1 = {
      name: "Guest One",
      email: `one-${suffix}@example.com`,
    };
    const guest2 = {
      name: "Guest Two",
      email: `two-${suffix}@example.com`,
    };

    const ctx1 = await browser.newContext();
    const ctx2 = await browser.newContext();
    const page1 = await ctx1.newPage();
    const page2 = await ctx2.newPage();

    // оба гостя выбирают один и тот же (первый) слот и заполняют формы,
    // но ещё никто не сабмитил — availability у обоих одинаковая
    async function prepareGuest(page: Page, guest: typeof guest1) {
      await page.goto("/");
      const card = page.locator(
        `#event-types .event-card[data-slug="${et.slug}"]`,
      );
      await expect(card).toBeVisible({ timeout: 10_000 });
      await card.click();
      await forceMoscowTimezone(page);
      const slot = page.locator("#time-slots .slot").first();
      await expect(slot).toBeVisible({ timeout: 10_000 });
      const slotText = (await slot.innerText()).trim();
      await slot.click();
      await expect(page.locator("#booking-section")).not.toHaveClass(/hidden/);
      await page.locator("#name").fill(guest.name);
      await page.locator("#email").fill(guest.email);
      return slotText;
    }

    const slotText1 = await prepareGuest(page1, guest1);
    const slotText2 = await prepareGuest(page2, guest2);
    expect(slotText2).toBe(slotText1);

    // первый гость подтверждает успешно
    await page1.locator("#booking-form button[type=submit]").click();
    await expect(page1.locator("#booking-result")).not.toHaveClass(/hidden/, {
      timeout: 10_000,
    });
    await expect(page1.locator("#booking-result")).toContainText(
      "Бронирование подтверждено",
    );
    await expect(page1.locator("#booking-result")).toContainText(guest1.name);
    await expect(page1.locator("#booking-result")).not.toContainText(
      guest1.email,
    );

    // второй сабмитит тот же слот — серверный 409, UI показывает баннер
    await page2.locator("#booking-form button[type=submit]").click();
    const banner = page2.locator("#conflict-banner");
    await expect(banner).not.toHaveClass(/hidden/, { timeout: 10_000 });
    await expect(banner).toContainText("Это время уже занято");
    await expect(page2.locator("#booking-section")).toHaveClass(/hidden/);
    await expect(page2.locator("#booking-result")).toHaveClass(/hidden/);

    // availability гостя №2 перечитана: занятый слот исчез из списка
    const slotsAfter = page2.locator("#time-slots .slot");
    await expect(slotsAfter.first()).toBeVisible({ timeout: 10_000 });
    await expect(page2.locator("#time-slots")).not.toContainText(slotText1);

    // owner-режим персистится в localStorage, init перечитает список после reload
    await ownerPage.reload();
    await expect(ownerPage.locator("#owner-section")).not.toHaveClass(/hidden/);

    // у владельца ровно одно бронирование на этот слот — от гостя №1
    // (ищем по уникальному email: текст слота может совпасть в параллельных тестах)
    const cards = ownerPage
      .locator("#owner-bookings-list .owner-card")
      .filter({ hasText: guest1.email });
    await expect(cards).toHaveCount(1, { timeout: 10_000 });
    await expect(cards.first()).toContainText(
      `${guest1.name} (${guest1.email})`,
    );
    await expect(cards.first()).toContainText(slotText1);
    await expect(cards.first()).not.toContainText(guest2.email);

    await ctx1.close();
    await ctx2.close();
    await ownerContext.close();
  });

  test("невалидный email показывает ошибку валидации без запроса", async ({
    page,
  }) => {
    await page.goto("/");
    const card = page.locator(
      '#event-types .event-card[data-slug="30min-call"]',
    );
    await expect(card).toBeVisible({ timeout: 10_000 });
    await card.click();
    await expect(page.locator("#time-slots .slot").first()).toBeVisible({
      timeout: 10_000,
    });
    await page.locator("#time-slots .slot").first().click();
    await expect(page.locator("#booking-section")).not.toHaveClass(/hidden/);
    await page.locator("#name").fill("A");
    await page.locator("#email").fill("not-an-email");
    await page.locator("#booking-form button[type=submit]").click();
    await expect(page.locator("#form-error")).not.toHaveClass(/hidden/);
    await expect(page.locator("#form-error")).toContainText(/email/i);
  });

  test("мобильный viewport: слот сворачивает список, назад возвращает с сохранённым выбором", async ({
    browser,
  }) => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ]) {
      const ctx = await browser.newContext({ viewport });
      const page = await ctx.newPage();
      await page.goto("/");
      const card = page.locator(
        '#event-types .event-card[data-slug="30min-call"]',
      );
      await expect(card).toBeVisible({ timeout: 10_000 });
      await card.click();
      const slot = page.locator("#time-slots .slot").first();
      await expect(slot).toBeVisible({ timeout: 10_000 });
      const slotText = (await slot.innerText()).trim();
      await slot.click();

      await expect(page.locator("#booking-section")).not.toHaveClass(/hidden/);
      await expect(page.locator("#availability-section")).toHaveClass(/hidden/);
      await expect(page.locator("#back-to-slots")).toBeVisible();
      await page.locator("#name").fill("Mobile Guest");
      const startAtValue = await page.locator("#startAt").inputValue();
      expect(startAtValue).toBeTruthy();

      await page.locator("#back-to-slots").click();
      await expect(page.locator("#availability-section")).not.toHaveClass(
        /hidden/,
      );
      await expect(page.locator("#booking-section")).toHaveClass(/hidden/);
      await expect(page.locator("#time-slots .slot.selected")).toContainText(
        slotText,
      );
      expect(await page.locator("#name").inputValue()).toBe("Mobile Guest");
      expect(await page.locator("#startAt").inputValue()).toBe(startAtValue);

      // повторный выбор и успешное бронирование
      await page.locator("#time-slots .slot.selected").click();
      await expect(page.locator("#booking-section")).not.toHaveClass(/hidden/);
      await page.locator("#email").fill(`mobile-${Date.now()}@example.com`);
      await page.locator("#booking-form button[type=submit]").click();
      await expect(page.locator("#booking-result")).not.toHaveClass(/hidden/, {
        timeout: 10_000,
      });
      await expect(page.locator("#booking-result")).toContainText(
        "Бронирование подтверждено",
      );
      await ctx.close();
    }
  });

  test("desktop viewport: слот сворачивает список, назад возвращает с сохранённым выбором", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    const card = page.locator(
      '#event-types .event-card[data-slug="30min-call"]',
    );
    await expect(card).toBeVisible({ timeout: 10_000 });
    await card.click();
    const slot = page.locator("#time-slots .slot").first();
    const slotText = (await slot.innerText()).trim();
    await slot.click();
    await expect(page.locator("#booking-section")).not.toHaveClass(/hidden/);
    await expect(page.locator("#availability-section")).toHaveClass(/hidden/);
    await expect(page.locator("#back-to-slots")).toBeVisible();

    await page.locator("#back-to-slots").click();
    await expect(page.locator("#availability-section")).not.toHaveClass(
      /hidden/,
    );
    await expect(page.locator("#booking-section")).toHaveClass(/hidden/);
    await expect(page.locator("#time-slots .slot.selected")).toContainText(
      slotText,
    );
  });

  test("стрелочная пагинация слотов в браузере: страницы заменяются, границы disabled, возврат к выбранному слоту", async ({
    page,
  }) => {
    await page.goto("/");
    const card = page.locator(
      '#event-types .event-card[data-slug="30min-call"]',
    );
    await expect(card).toBeVisible({ timeout: 10_000 });
    await card.click();
    // Без forceMoscowTimezone: он дёргает перезагрузку Доступности и
    // гоняется с навигацией по страницам (как в desktop-тесте выше).

    const slots = page.locator("#time-slots .slot");
    await expect(slots.first()).toBeVisible({ timeout: 10_000 });
    const page1Count = await slots.count();
    expect(page1Count).toBeGreaterThan(0);
    expect(page1Count).toBeLessThanOrEqual(24);

    const firstOnPage1 = (await slots.first().innerText()).trim();
    await expect(page.locator("#slots-first")).toBeDisabled();
    await expect(page.locator("#slots-prev")).toBeDisabled();
    await expect(page.locator("#slots-next")).toBeEnabled();
    await expect(page.locator("#slots-last")).toBeEnabled();

    await page.locator("#slots-next").click();
    await expect(slots.first()).not.toHaveText(firstOnPage1);
    expect(await slots.count()).toBeLessThanOrEqual(24);

    const slotOnPage2 = (await slots.first().innerText()).trim();
    await slots.first().click();
    await expect(page.locator("#booking-section")).not.toHaveClass(/hidden/);
    await expect(page.locator("#availability-section")).toHaveClass(/hidden/);
    await page.screenshot({
      path: "test-results/neighbor-booking-form.png",
      fullPage: true,
    });
    await page.locator("#back-to-slots").click();
    await expect(page.locator("#availability-section")).not.toHaveClass(
      /hidden/,
    );
    await expect(page.locator("#time-slots .slot.selected")).toContainText(
      slotOnPage2,
    );
    await page.screenshot({
      path: "test-results/neighbor-back-to-page.png",
      fullPage: true,
    });

    await page.locator("#slots-prev").click();
    await expect(slots.first()).toHaveText(firstOnPage1);
    await page.locator("#slots-last").click();
    await expect(page.locator("#slots-next")).toBeDisabled();
    await expect(page.locator("#slots-last")).toBeDisabled();
    await expect(page.locator("#slots-prev")).toBeEnabled();

    await page.locator("#slots-first").click();
    await expect(slots.first()).toHaveText(firstOnPage1);
    await expect(page.locator("#slots-first")).toBeDisabled();
    await expect(page.locator("#slots-prev")).toBeDisabled();

    // кнопка «К ближайшим слотам»: возврат с последней страницы клавиатурой
    await page.locator("#slots-last").click();
    await expect(slots.first()).not.toHaveText(firstOnPage1);
    await page.screenshot({
      path: "test-results/main-last-page.png",
      fullPage: true,
    });
    const nearest = page.locator("#slots-nearest");
    await expect(nearest).toBeEnabled();
    await expect(nearest).toHaveAttribute("aria-label", "К ближайшим слотам");
    await nearest.focus();
    await expect(nearest).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(slots.first()).toHaveText(firstOnPage1);
    await expect(slots.first()).toBeFocused();
    await page.screenshot({
      path: "test-results/main-back-to-first.png",
      fullPage: true,
    });
    await expect(nearest).toBeDisabled();
    await expect(page.locator("#slots-first")).toBeDisabled();
    await expect(page.locator("#slots-prev")).toBeDisabled();

    // узкий экран: кнопка видна, элементы не перекрываются и не выходят
    // за границы контейнера пагинации (компоновка может быть многострочной)
    await page.setViewportSize({ width: 375, height: 667 });
    await page.locator("#slots-next").click();
    await expect(page.locator("#slots-nearest")).toBeVisible();
    const geometry = await page.evaluate(() => {
      const box = (sel: string) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      };
      const overlaps = (
        a: { left: number; top: number; right: number; bottom: number },
        b: { left: number; top: number; right: number; bottom: number },
      ) =>
        a.left < b.right &&
        b.left < a.right &&
        a.top < b.bottom &&
        b.top < a.bottom;
      const container = box("#slots-pagination");
      const named: Record<string, ReturnType<typeof box>> = {
        slot: box("#time-slots .slot"),
        first: box("#slots-first"),
        nearest: box("#slots-nearest"),
        prev: box("#slots-prev"),
        next: box("#slots-next"),
        last: box("#slots-last"),
      };
      const inside = Object.entries(named).every(
        ([, b]) =>
          b &&
          container &&
          b.left >= container.left - 1 &&
          b.right <= container.right + 1 &&
          b.top >= container.top - 1 &&
          b.bottom <= container.bottom + 1,
      );
      const entries = Object.entries(named).filter(
        (e): e is [string, NonNullable<ReturnType<typeof box>>] => !!e[1],
      );
      const overlapped: string[] = [];
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          if (overlaps(entries[i][1], entries[j][1]))
            overlapped.push(`${entries[i][0]}×${entries[j][0]}`);
        }
      }
      return { inside, overlapped, boxes: named, container };
    });
    expect(geometry.inside, JSON.stringify(geometry)).toBe(true);
    expect(geometry.overlapped, JSON.stringify(geometry)).toEqual([]);
    await page.screenshot({ path: "test-results/nearest-mobile.png" });
    // активация пробелом (Space) на узком экране
    await page.locator("#slots-nearest").focus();
    await page.keyboard.press("Space");
    await expect(slots.first()).toHaveText(firstOnPage1);
    await expect(slots.first()).toBeFocused();
    await page.screenshot({
      path: "test-results/mobile-after-space.png",
      fullPage: true,
    });
  });
});
