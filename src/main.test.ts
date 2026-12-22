import { describe, it, expect, beforeEach, vi } from "vitest";

function setupDom(): void {
  try {
    localStorage.clear();
  } catch {
    // jsdom without --localstorage-file
  }
  document.body.innerHTML = `
    <header class="header">
      <div class="container">
        <h1>Календарь звонков</h1>
        <p class="subtitle">Выберите тип встречи</p>
        <span class="badge">демо данные</span>
        <span id="health-status" class="health-status health-unknown"><span class="health-dot"></span><span class="health-text">API: проверка…</span></span>
        <div class="hero-actions">
          <a href="#event-types-section" class="btn" id="cta-book">Выбрать время</a>
          <button type="button" class="btn btn-secondary" id="owner-cta">Я — владелец</button>
        </div>
      </div>
    </header>
    <main class="container">
      <section id="how-it-works">
        <h2>Как это работает</h2>
        <div class="steps">
          <article class="card step"><div class="step-number">1</div><h3>Выберите тип</h3></article>
          <article class="card step"><div class="step-number">2</div><h3>Выберите время</h3></article>
          <article class="card step"><div class="step-number">3</div><h3>Подтвердите</h3></article>
        </div>
      </section>
      <section id="event-types-section"><div id="event-types"></div></section>
      <section id="availability-section" class="hidden"><p id="availability-meta"></p><div id="slots-pagination" class="slots-pagination"><div class="slots-nav-side"><button type="button" class="slots-arrow" id="slots-first" aria-label="К первой странице" title="К первой странице" disabled>«</button><button type="button" class="slots-nearest" id="slots-nearest" aria-label="К ближайшим слотам" title="К ближайшим слотам" disabled>К ближайшим слотам</button><button type="button" class="slots-arrow" id="slots-prev" aria-label="Предыдущая страница" title="Предыдущая страница" disabled>‹</button></div><div id="time-slots" class="slots"></div><div class="slots-nav-side"><button type="button" class="slots-arrow" id="slots-next" aria-label="Следующая страница" title="Следующая страница" disabled>›</button><button type="button" class="slots-arrow" id="slots-last" aria-label="К последней странице" title="К последней странице" disabled>»</button></div></div></section>
      <section id="booking-section" class="hidden">
        <button type="button" id="back-to-slots">← Выбрать другое время</button>
        <form id="booking-form"><input id="name"/><input id="email"/><input id="startAt"/><select id="timezone"><option value="Europe/Moscow">Europe/Moscow</option><option value="UTC">UTC</option></select><p id="form-error" class="hidden"></p></form>
        <div id="booking-result" class="hidden"></div>
      </section>
      <section id="owner-section" class="hidden">
        <form id="owner-form"><input type="hidden" id="owner-edit-id"/><input id="owner-title"/><input id="owner-slug"/><textarea id="owner-description"></textarea><input id="owner-duration"/><button id="owner-submit"></button><button id="owner-cancel"></button><p id="owner-form-error" class="hidden"></p><p id="owner-form-success" class="hidden"></p></form>
        <div id="owner-list"></div>
        <div id="owner-bookings"><div id="owner-bookings-list"></div></div>
      </section>
      <section id="benefits"></section>
      <section id="faq"></section>
    </main>
    <div id="toast" class="toast hidden" role="status" aria-live="polite">Раздел владельца в разработке</div>
    <div id="conflict-banner" class="hidden" role="alert"><span>Это время уже занято. Выберите другой слот.</span><button id="conflict-close">Закрыть</button></div>
  `;
}

describe("Главная страница", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("hero содержит 2 CTA с корректными id", () => {
    expect(document.getElementById("cta-book")).toBeTruthy();
    expect(document.getElementById("owner-cta")).toBeTruthy();
    expect(document.getElementById("cta-book")?.getAttribute("href")).toBe(
      "#event-types-section",
    );
    expect(document.getElementById("owner-cta")?.textContent?.trim()).toBe(
      "Я — владелец",
    );
  });

  it("блок Как это работает содержит 3 шага", () => {
    const steps = document.querySelectorAll("#how-it-works .step");
    expect(steps.length).toBe(3);
    const numbers = [...steps].map((s) =>
      s.querySelector(".step-number")?.textContent?.trim(),
    );
    expect(numbers).toEqual(["1", "2", "3"]);
  });

  it('клик "Я — владелец" открывает секцию владельца (только для владельца)', async () => {
    vi.resetModules();
    await import("./main");
    await vi.advanceTimersByTimeAsync(500);

    const ownerBtn = document.getElementById("owner-cta") as HTMLButtonElement;
    const ownerSection = document.getElementById(
      "owner-section",
    ) as HTMLElement;

    expect(ownerSection.classList.contains("hidden")).toBe(true);
    expect(ownerBtn.textContent?.trim()).toBe("Я — владелец");

    ownerBtn.click();
    await vi.advanceTimersByTimeAsync(5000);

    expect(ownerSection.classList.contains("hidden")).toBe(false);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();

    // повторный клик — выход
    ownerBtn.click();
    expect(ownerSection.classList.contains("hidden")).toBe(true);
  });

  it("при 409 показывает баннер «время занято» и перегружает слоты", async () => {
    const json = (b: unknown, s = 200) =>
      new Response(JSON.stringify(b), {
        status: s,
        headers: { "Content-Type": "application/json" },
      });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u =
          typeof url === "string"
            ? url
            : ((url as { url?: string })?.url ?? String(url));
        if (u.includes("/public/bookings"))
          return json(
            { code: "Conflict", message: "Slot already booked" },
            409,
          );
        if (u.includes("/availability"))
          return json([
            {
              startAt: "2026-12-21T09:00:00.000Z",
              endAt: "2026-12-21T09:30:00.000Z",
            },
          ]);
        return json([
          {
            id: "evt_1",
            ownerId: "owner_1",
            title: "30 мин",
            slug: "30min-call",
            durationMinutes: 30,
            status: "active",
            createdAt: "2026-01-10T10:00:00Z",
            updatedAt: "2026-01-10T10:00:00Z",
          },
        ]);
      }),
    );
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    document.querySelector<HTMLElement>(".slot")?.click();
    (document.getElementById("name") as HTMLInputElement).value = "Ivan";
    (document.getElementById("email") as HTMLInputElement).value =
      "ivan@example.com";
    document
      .getElementById("booking-form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(100);

    const banner = document.getElementById("conflict-banner");
    expect(banner?.classList.contains("hidden")).toBe(false);
    expect(banner?.textContent).toMatch(/уже занято/i);
    expect(document.querySelector(".slot")).toBeTruthy();
    vi.unstubAllGlobals();
  });

  it("§5.2 успешное подтверждение: имя, встреча, дата, время, статус — без JSON и служебных полей", async () => {
    const json = (b: unknown, s = 200) =>
      new Response(JSON.stringify(b), {
        status: s,
        headers: { "Content-Type": "application/json" },
      });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u =
          typeof url === "string"
            ? url
            : ((url as { url?: string })?.url ?? String(url));
        if (u.includes("/public/bookings"))
          return json(
            {
              id: "booking_secret_id",
              eventTypeId: "evt_1",
              ownerId: "owner_1",
              attendee: { name: "Ivan", email: "ivan@example.com" },
              startAt: "2026-12-21T09:00:00.000Z",
              endAt: "2026-12-21T09:30:00.000Z",
              timezone: "Europe/Moscow",
              status: "confirmed",
              createdAt: "2026-12-18T00:00:00Z",
            },
            201,
          );
        if (u.includes("/availability"))
          return json([
            {
              startAt: "2026-12-21T09:00:00.000Z",
              endAt: "2026-12-21T09:30:00.000Z",
            },
          ]);
        return json([
          {
            id: "evt_1",
            ownerId: "owner_1",
            title: "Созвон 30",
            slug: "30min-call",
            durationMinutes: 30,
            status: "active",
            createdAt: "2026-01-10T10:00:00Z",
            updatedAt: "2026-01-10T10:00:00Z",
          },
        ]);
      }),
    );
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    document.querySelector<HTMLElement>(".slot")?.click();
    (document.getElementById("name") as HTMLInputElement).value = "Ivan";
    (document.getElementById("email") as HTMLInputElement).value =
      "ivan@example.com";
    document
      .getElementById("booking-form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(100);

    const result = document.getElementById("booking-result");
    expect(result?.classList.contains("hidden")).toBe(false);
    expect(result?.textContent).toContain("Ivan");
    expect(result?.textContent).toContain("Созвон 30");
    expect(result?.textContent).toContain("21");
    expect(result?.textContent).toContain("12:00 — 12:30");
    expect(result?.textContent).toContain("Подтверждено");
    expect(result?.querySelector("pre")).toBeNull();
    expect(result?.textContent).not.toContain("booking_secret_id");
    expect(result?.textContent).not.toContain("Europe/Moscow");
    expect(result?.textContent).not.toContain("ivan@example.com");
    expect(result?.textContent).not.toContain('"startAt"');
    vi.unstubAllGlobals();
  });

  it("§5.3 безопасный вывод: имя гостя с HTML отображается текстом, не разметкой и не исполняется", async () => {
    const json = (b: unknown, s = 200) =>
      new Response(JSON.stringify(b), {
        status: s,
        headers: { "Content-Type": "application/json" },
      });
    const payload = "<script>alert(1)</script>";
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u =
          typeof url === "string"
            ? url
            : ((url as { url?: string })?.url ?? String(url));
        if (u.includes("/public/bookings"))
          return json(
            {
              id: "booking_xss",
              eventTypeId: "evt_1",
              ownerId: "owner_1",
              attendee: { name: payload, email: "ivan@example.com" },
              startAt: "2026-12-21T09:00:00.000Z",
              endAt: "2026-12-21T09:30:00.000Z",
              timezone: "Europe/Moscow",
              status: "confirmed",
              createdAt: "2026-12-18T00:00:00Z",
            },
            201,
          );
        if (u.includes("/availability"))
          return json([
            {
              startAt: "2026-12-21T09:00:00.000Z",
              endAt: "2026-12-21T09:30:00.000Z",
            },
          ]);
        return json([
          {
            id: "evt_1",
            ownerId: "owner_1",
            title: "Созвон 30",
            slug: "30min-call",
            durationMinutes: 30,
            status: "active",
            createdAt: "2026-01-10T10:00:00Z",
            updatedAt: "2026-01-10T10:00:00Z",
          },
        ]);
      }),
    );
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    document.querySelector<HTMLElement>(".slot")?.click();
    (document.getElementById("name") as HTMLInputElement).value = payload;
    (document.getElementById("email") as HTMLInputElement).value =
      "ivan@example.com";
    document
      .getElementById("booking-form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(100);

    const result = document.getElementById("booking-result");
    expect(result?.classList.contains("hidden")).toBe(false);
    expect(result?.textContent).toContain(payload);
    expect(result?.querySelector("script")).toBeNull();
    expect(result?.innerHTML).toContain("&lt;script&gt;");
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("§5.3 безопасный вывод: email гостя с HTML в списке владельца отображается текстом, не разметкой и не исполняется", async () => {
    const json = (b: unknown, s = 200) =>
      new Response(JSON.stringify(b), {
        status: s,
        headers: { "Content-Type": "application/json" },
      });
    const payloadEmail = '<img src=x onerror="alert(1)">@example.com';
    const alertSpy = vi.spyOn(window, "alert").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u =
          typeof url === "string"
            ? url
            : ((url as { url?: string })?.url ?? String(url));
        if (u.includes("/owner/bookings"))
          return json({
            items: [
              {
                id: "booking_xss_email",
                eventTypeId: "evt_1",
                ownerId: "owner_1",
                attendee: { name: "Ivan", email: payloadEmail },
                startAt: "2026-12-21T09:00:00.000Z",
                endAt: "2026-12-21T09:30:00.000Z",
                timezone: "Europe/Moscow",
                status: "confirmed",
                createdAt: "2026-12-18T00:00:00Z",
              },
            ],
            total: 1,
          });
        return json([]);
      }),
    );
    vi.resetModules();
    setupDom();
    // jsdom без --localstorage-file: подменяем хранилище, чтобы isOwner() сработал
    const store = new Map<string, string>([["owner_token", "mock-owner"]]);
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, String(v)),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      length: store.size,
    });
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);

    const list = document.getElementById("owner-bookings-list");
    expect(list?.textContent).toContain(`Ivan (${payloadEmail})`);
    expect(list?.querySelector("script")).toBeNull();
    expect(list?.querySelector("img")).toBeNull();
    expect(list?.innerHTML).toContain("&lt;img");
    expect(alertSpy).not.toHaveBeenCalled();
    alertSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it("мобильный сценарий: слот → форма (список свёрнут) → назад (слот и ввод сохранены)", async () => {
    const json = (b: unknown, s = 200) =>
      new Response(JSON.stringify(b), {
        status: s,
        headers: { "Content-Type": "application/json" },
      });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u =
          typeof url === "string"
            ? url
            : String((url as { url?: string })?.url ?? url);
        if (u.includes("/availability"))
          return json([
            {
              startAt: "2026-12-21T09:00:00.000Z",
              endAt: "2026-12-21T09:30:00.000Z",
            },
            {
              startAt: "2026-12-21T10:00:00.000Z",
              endAt: "2026-12-21T10:30:00.000Z",
            },
          ]);
        return json([
          {
            id: "evt_1",
            ownerId: "owner_1",
            title: "30 мин",
            slug: "30min-call",
            durationMinutes: 30,
            status: "active",
            createdAt: "2026-01-10T10:00:00Z",
            updatedAt: "2026-01-10T10:00:00Z",
          },
        ]);
      }),
    );
    vi.stubGlobal(
      "matchMedia",
      vi.fn((q: string) => ({
        matches: q.includes("720"),
        media: q,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        onchange: null,
        dispatchEvent: vi.fn(() => false),
      })),
    );
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    const slot = document.querySelector<HTMLElement>(".slot");
    slot?.click();
    await vi.advanceTimersByTimeAsync(100);

    const availability = document.getElementById("availability-section");
    const booking = document.getElementById("booking-section");
    const startAt = document.getElementById("startAt") as HTMLInputElement;
    expect(booking?.classList.contains("hidden")).toBe(false);
    expect(availability?.classList.contains("hidden")).toBe(true);
    expect(startAt.value).toBeTruthy();
    expect(startAt.dataset.iso).toBe("2026-12-21T09:00:00.000Z");

    (document.getElementById("name") as HTMLInputElement).value = "Ivan";
    document.getElementById("back-to-slots")?.click();
    await vi.advanceTimersByTimeAsync(100);

    expect(availability?.classList.contains("hidden")).toBe(false);
    expect(booking?.classList.contains("hidden")).toBe(true);
    // выбранный слот не сброшен: подсветка восстановлена, форма готова к повторному выбору
    expect(document.querySelector(".slot.selected")).toBe(slot);
    expect((document.getElementById("name") as HTMLInputElement).value).toBe(
      "Ivan",
    );
    expect(startAt.value).toBeTruthy();

    // повторный выбор того же слота снова открывает форму
    slot?.click();
    expect(booking?.classList.contains("hidden")).toBe(false);
    expect(availability?.classList.contains("hidden")).toBe(true);
    vi.unstubAllGlobals();
  });

  function requestUrl(url: unknown): string {
    return typeof url === "string"
      ? url
      : String((url as { url?: string })?.url ?? url);
  }

  function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  function slotsResponse(
    count: number,
    base = Date.UTC(2026, 11, 21, 6, 0, 0),
  ): Response {
    const slots = Array.from({ length: count }, (_, i) => ({
      startAt: new Date(base + i * 30 * 60 * 1000).toISOString(),
      endAt: new Date(base + (i + 1) * 30 * 60 * 1000).toISOString(),
    }));
    return jsonResponse(slots);
  }

  function eventTypesResponse(
    types: Array<{ id: string; title: string; slug: string }> = [
      { id: "evt_1", title: "30 мин", slug: "30min-call" },
    ],
  ): Response {
    return jsonResponse(
      types.map((t) => ({
        ownerId: "owner_1",
        durationMinutes: 30,
        status: "active",
        createdAt: "2026-01-10T10:00:00Z",
        updatedAt: "2026-01-10T10:00:00Z",
        ...t,
      })),
    );
  }

  function bookingResponse(): Response {
    return jsonResponse(
      {
        id: "booking_1",
        eventTypeId: "evt_1",
        ownerId: "owner_1",
        attendee: { name: "Ivan", email: "ivan@example.com" },
        startAt: "2026-12-22T03:00:00.000Z",
        endAt: "2026-12-22T03:30:00.000Z",
        timezone: "Europe/Moscow",
        status: "confirmed",
        createdAt: "2026-12-20T00:00:00Z",
      },
      201,
    );
  }

  async function mountMain(): Promise<void> {
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);
  }

  function paginationButtons() {
    return {
      first: document.getElementById("slots-first") as HTMLButtonElement,
      nearest: document.getElementById("slots-nearest") as HTMLButtonElement,
      prev: document.getElementById("slots-prev") as HTMLButtonElement,
      next: document.getElementById("slots-next") as HTMLButtonElement,
      last: document.getElementById("slots-last") as HTMLButtonElement,
    };
  }

  function renderedSlots(): NodeListOf<HTMLElement> {
    return document.querySelectorAll<HTMLElement>("#time-slots .slot");
  }

  it("пагинация 60 слотов: страницы 24/24/12, стрелки, границы и повторные нажатия", async () => {
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = requestUrl(url);
      if (u.includes("/availability")) return slotsResponse(60);
      return eventTypesResponse();
    });
    vi.stubGlobal("fetch", fetchMock);
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);

    const { first, nearest, prev, next, last } = paginationButtons();
    const availabilityCalls = () =>
      fetchMock.mock.calls.filter(([url]) =>
        requestUrl(url).includes("/availability"),
      ).length;

    expect(first.tagName).toBe("BUTTON");
    expect(nearest.tagName).toBe("BUTTON");
    expect(nearest.type).toBe("button");
    expect(nearest.getAttribute("aria-label")).toBe("К ближайшим слотам");
    expect(nearest.title).toBe("К ближайшим слотам");
    expect(nearest.textContent).toContain("К ближайшим слотам");
    expect(first.getAttribute("aria-label")).toBe("К первой странице");
    expect(first.title).toBe("К первой странице");
    expect(prev.getAttribute("aria-label")).toBe("Предыдущая страница");
    expect(prev.title).toBe("Предыдущая страница");
    expect(next.getAttribute("aria-label")).toBe("Следующая страница");
    expect(next.title).toBe("Следующая страница");
    expect(last.getAttribute("aria-label")).toBe("К последней странице");
    expect(last.title).toBe("К последней странице");
    expect(
      [...document.querySelectorAll(".slots-nav-side")].map((side) =>
        side.textContent?.replace(/\s/g, ""),
      ),
    ).toEqual(["«Кближайшимслотам‹", "›»"]);

    expect(renderedSlots().length).toBe(24);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);
    const page1First = renderedSlots()[0]?.textContent;

    next.click();
    const page2First = renderedSlots()[0]?.textContent;
    expect(renderedSlots().length).toBe(24);
    expect(first.disabled).toBe(false);
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);
    expect(page2First).not.toBe(page1First);

    last.click();
    const page3First = renderedSlots()[0]?.textContent;
    expect(renderedSlots().length).toBe(12);
    expect(first.disabled).toBe(false);
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(true);
    expect(last.disabled).toBe(true);

    // повторные нажатия на границе не меняют страницу и не дают пустого списка
    next.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    last.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(renderedSlots().length).toBe(12);
    expect(renderedSlots()[0]?.textContent).toBe(page3First);

    prev.click();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page2First);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);

    first.click();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page1First);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);

    prev.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    first.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page1First);

    last.click();
    expect(renderedSlots().length).toBe(12);
    first.click();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page1First);

    expect(
      document.getElementById("slots-pagination")?.classList,
    ).not.toContain("hidden");
    expect(availabilityCalls()).toBe(1);
    vi.unstubAllGlobals();
  });

  it("«К ближайшим слотам»: с последней страницы на первую без API, повторный клик и переход к бронированию", async () => {
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = requestUrl(url);
      if (u.includes("/availability")) return slotsResponse(60);
      return eventTypesResponse();
    });
    vi.stubGlobal("fetch", fetchMock);
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);

    const { first, nearest, prev, next, last } = paginationButtons();
    const availabilityCalls = () =>
      fetchMock.mock.calls.filter(([url]) =>
        requestUrl(url).includes("/availability"),
      ).length;
    const page1First = renderedSlots()[0]?.textContent;
    expect(nearest.disabled).toBe(true);

    last.click();
    expect(renderedSlots().length).toBe(12);
    expect(nearest.disabled).toBe(false);
    expect(first.disabled).toBe(false);
    expect(prev.disabled).toBe(false);

    // кнопка фокусируема (клавиатурная доступность)
    nearest.focus();
    expect(document.activeElement).toBe(nearest);

    nearest.click();
    expect(document.activeElement).toBe(renderedSlots()[0]);
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page1First);
    expect(nearest.disabled).toBe(true);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(availabilityCalls()).toBe(1);

    // повторное нажатие на первой странице: без запросов и без изменений
    nearest.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page1First);
    expect(availabilityCalls()).toBe(1);

    // после возврата можно выбрать ближайший слот и перейти к бронированию
    renderedSlots()[0]?.click();
    expect(
      document.getElementById("booking-section")?.classList.contains("hidden"),
    ).toBe(false);
    expect(
      (document.getElementById("startAt") as HTMLInputElement).dataset.iso,
    ).toBeTruthy();
    expect(availabilityCalls()).toBe(1);
    vi.unstubAllGlobals();
  });

  it("пагинация ровно 24 слота: одна страница, все стрелки недоступны", async () => {
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = requestUrl(url);
      if (u.includes("/availability")) return slotsResponse(24);
      return eventTypesResponse();
    });
    vi.stubGlobal("fetch", fetchMock);
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);

    const { first, prev, next, last } = paginationButtons();
    expect(renderedSlots().length).toBe(24);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(true);
    expect(last.disabled).toBe(true);
    expect(
      document.getElementById("slots-pagination")?.classList,
    ).not.toContain("hidden");

    const firstText = renderedSlots()[0]?.textContent;
    next.click();
    last.click();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(firstText);
    expect(
      fetchMock.mock.calls.filter(([url]) =>
        requestUrl(url).includes("/availability"),
      ).length,
    ).toBe(1);
    vi.unstubAllGlobals();
  });

  it("пагинация ровно 48 слотов: две страницы по 24", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/availability")) return slotsResponse(48);
        return eventTypesResponse();
      }),
    );
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);

    const { first, prev, next, last } = paginationButtons();
    const page1First = renderedSlots()[0]?.textContent;
    expect(renderedSlots().length).toBe(24);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);

    next.click();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).not.toBe(page1First);
    expect(first.disabled).toBe(false);
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(true);
    expect(last.disabled).toBe(true);

    prev.click();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page1First);
    vi.unstubAllGlobals();
  });

  it("пустая Доступность: сообщение и скрытая панель навигации", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/availability")) return slotsResponse(0);
        return eventTypesResponse();
      }),
    );
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);

    const { first, nearest, prev, next, last } = paginationButtons();
    expect(nearest.disabled).toBe(true);
    expect(renderedSlots().length).toBe(0);
    expect(document.getElementById("time-slots")?.textContent).toContain(
      "Нет доступных слотов",
    );
    expect(
      document.getElementById("slots-pagination")?.classList.contains("hidden"),
    ).toBe(true);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(true);
    expect(last.disabled).toBe(true);
    vi.unstubAllGlobals();
  });

  it("ошибка загрузки Доступности скрывает панель навигации", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/availability"))
          return jsonResponse({ code: "Error", message: "boom" }, 500);
        return eventTypesResponse();
      }),
    );
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);

    expect(document.getElementById("time-slots")?.textContent).toContain(
      "boom",
    );
    expect(
      document.getElementById("slots-pagination")?.classList.contains("hidden"),
    ).toBe(true);
    vi.unstubAllGlobals();
  });

  it("«Выбрать другое время» возвращает на страницу выбранного слота и сохраняет ввод", async () => {
    let availabilityCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/public/bookings")) return bookingResponse();
        if (u.includes("/availability")) {
          availabilityCalls += 1;
          return slotsResponse(60);
        }
        return eventTypesResponse();
      }),
    );
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    const page1First = renderedSlots()[0]?.textContent;
    document.getElementById("slots-next")?.click();

    const page2First = renderedSlots()[0]?.textContent;
    const slot = renderedSlots()[5];
    const selectedSlotText = slot?.textContent;
    slot.click();
    (document.getElementById("name") as HTMLInputElement).value = "Ivan";
    (document.getElementById("email") as HTMLInputElement).value =
      "ivan@example.com";
    const startAtBeforeBack = (
      document.getElementById("startAt") as HTMLInputElement
    ).value;
    document.getElementById("back-to-slots")?.click();

    expect(
      document
        .getElementById("availability-section")
        ?.classList.contains("hidden"),
    ).toBe(false);
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page2First);
    expect(
      document.querySelector<HTMLElement>(".slot.selected")?.textContent,
    ).toBe(selectedSlotText);
    expect((document.getElementById("name") as HTMLInputElement).value).toBe(
      "Ivan",
    );
    expect((document.getElementById("email") as HTMLInputElement).value).toBe(
      "ivan@example.com",
    );
    expect((document.getElementById("startAt") as HTMLInputElement).value).toBe(
      startAtBeforeBack,
    );

    // после успешного бронирования список сбрасывается на первую страницу,
    // но «Выбрать другое время» снова открывает страницу выбранного слота
    document.querySelector<HTMLElement>(".slot.selected")?.click();
    document
      .getElementById("booking-form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(100);

    expect(availabilityCalls).toBe(2);
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page1First);
    const { first, prev } = paginationButtons();
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);

    document.getElementById("back-to-slots")?.click();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page2First);
    expect(
      document.querySelector<HTMLElement>(".slot.selected")?.textContent,
    ).toBe(selectedSlotText);
    expect((document.getElementById("name") as HTMLInputElement).value).toBe(
      "Ivan",
    );
    expect((document.getElementById("email") as HTMLInputElement).value).toBe(
      "ivan@example.com",
    );
    vi.unstubAllGlobals();
  });

  it("если выбранный слот исчез после перезагрузки, возврат использует сохранённую страницу в пределах диапазона", async () => {
    let availabilityCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/public/bookings")) return bookingResponse();
        if (u.includes("/availability")) {
          availabilityCalls += 1;
          return availabilityCalls === 1
            ? slotsResponse(60)
            : slotsResponse(36, Date.UTC(2027, 0, 4, 6, 0, 0));
        }
        return eventTypesResponse();
      }),
    );
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    const page1First = renderedSlots()[0]?.textContent;
    document.getElementById("slots-last")?.click();
    expect(renderedSlots().length).toBe(12);
    renderedSlots()[0]?.click();
    (document.getElementById("name") as HTMLInputElement).value = "Ivan";
    (document.getElementById("email") as HTMLInputElement).value =
      "ivan@example.com";
    const startAtValue = (
      document.getElementById("startAt") as HTMLInputElement
    ).value;

    document
      .getElementById("booking-form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(100);

    expect(availabilityCalls).toBe(2);
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toContain("04 янв.");
    expect(renderedSlots()[0]?.textContent).not.toBe(page1First);

    document.getElementById("back-to-slots")?.click();
    const { first, prev, next, last } = paginationButtons();
    expect(renderedSlots().length).toBe(12);
    expect(first.disabled).toBe(false);
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(true);
    expect(last.disabled).toBe(true);
    expect(document.querySelector(".slot.selected")).toBeNull();
    expect((document.getElementById("name") as HTMLInputElement).value).toBe(
      "Ivan",
    );
    expect((document.getElementById("email") as HTMLInputElement).value).toBe(
      "ivan@example.com",
    );
    expect((document.getElementById("startAt") as HTMLInputElement).value).toBe(
      startAtValue,
    );
    vi.unstubAllGlobals();
  });

  it("при выборе другого типа встречи Доступность открывается на первой странице", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/availability")) {
          return u.includes("/event-types/second/")
            ? slotsResponse(60, Date.UTC(2027, 0, 4, 6, 0, 0))
            : slotsResponse(60);
        }
        return eventTypesResponse([
          { id: "evt_1", title: "Первый", slug: "first" },
          { id: "evt_2", title: "Второй", slug: "second" },
        ]);
      }),
    );
    await mountMain();

    const cards = document.querySelectorAll<HTMLElement>(".event-card");
    cards[0]?.click();
    await vi.advanceTimersByTimeAsync(100);
    document.getElementById("slots-next")?.click();
    expect(renderedSlots().length).toBe(24);
    const firstTypePage2 = renderedSlots()[0]?.textContent;

    cards[1]?.click();
    await vi.advanceTimersByTimeAsync(100);
    const { first, prev, next, last } = paginationButtons();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).not.toBe(firstTypePage2);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);
    expect(cards[1]?.classList.contains("selected")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("во время загрузки нового типа встречи старые слоты не показываются, пагинация скрыта и отключена", async () => {
    let resolveSecond: ((response: Response) => void) | undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/availability")) {
          if (u.includes("/event-types/second/")) {
            return new Promise<Response>((resolve) => {
              resolveSecond = resolve;
            });
          }
          return slotsResponse(60);
        }
        return eventTypesResponse([
          { id: "evt_1", title: "Первый", slug: "first" },
          { id: "evt_2", title: "Второй", slug: "second" },
        ]);
      }),
    );
    await mountMain();

    const cards = document.querySelectorAll<HTMLElement>(".event-card");
    cards[0]?.click();
    await vi.advanceTimersByTimeAsync(100);
    document.getElementById("slots-next")?.click();
    const firstTypePage2 = renderedSlots()[0]?.textContent;
    expect(renderedSlots().length).toBe(24);

    cards[1]?.click();
    expect(renderedSlots().length).toBe(0);
    expect(document.getElementById("time-slots")?.textContent).toContain(
      "Загрузка слотов",
    );
    expect(
      document.getElementById("slots-pagination")?.classList.contains("hidden"),
    ).toBe(true);
    const { first, prev, next, last } = paginationButtons();
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(true);
    expect(last.disabled).toBe(true);

    // даже принудительный клик по стрелке не возвращает слоты старого типа
    next.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(renderedSlots().length).toBe(0);
    expect(document.getElementById("time-slots")?.textContent).toContain(
      "Загрузка слотов",
    );

    await vi.advanceTimersByTimeAsync(0);
    expect(resolveSecond).toBeTypeOf("function");
    resolveSecond?.(slotsResponse(60, Date.UTC(2027, 0, 4, 6, 0, 0)));
    await vi.advanceTimersByTimeAsync(100);

    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).not.toBe(firstTypePage2);
    expect(
      document.getElementById("slots-pagination")?.classList.contains("hidden"),
    ).toBe(false);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);
    vi.unstubAllGlobals();
  });

  it("при смене часового пояса список перезапрашивается с первой страницы в новом поясе", async () => {
    const availabilityUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/availability")) {
          availabilityUrls.push(u);
          return slotsResponse(60);
        }
        return eventTypesResponse();
      }),
    );
    await mountMain();
    const timezone = document.getElementById("timezone") as HTMLSelectElement;
    timezone.value = "Europe/Moscow";
    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    const moscowPage1First = renderedSlots()[0]?.textContent;
    document.getElementById("slots-next")?.click();
    const moscowPage2First = renderedSlots()[0]?.textContent;

    timezone.value = "UTC";
    timezone.dispatchEvent(new Event("change"));
    await vi.advanceTimersByTimeAsync(100);

    expect(availabilityUrls.length).toBe(2);
    expect(decodeURIComponent(availabilityUrls[0] ?? "")).toContain(
      "timezone=Europe/Moscow",
    );
    expect(decodeURIComponent(availabilityUrls[1] ?? "")).toContain(
      "timezone=UTC",
    );
    const { first, prev, next, last } = paginationButtons();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).not.toBe(moscowPage1First);
    expect(renderedSlots()[0]?.textContent).toContain("06:00 — 06:30");
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);

    next.click();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).not.toBe(moscowPage2First);
    expect(renderedSlots()[0]?.textContent).toContain("18:00 — 18:30");
    vi.unstubAllGlobals();
  });

  it("при 409 Доступность перезагружается и открывается первая страница", async () => {
    let availabilityCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/public/bookings")) {
          return jsonResponse(
            { code: "Conflict", message: "Slot already booked" },
            409,
          );
        }
        if (u.includes("/availability")) {
          availabilityCalls += 1;
          return slotsResponse(60);
        }
        return eventTypesResponse();
      }),
    );
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    const page1First = renderedSlots()[0]?.textContent;
    document.getElementById("slots-next")?.click();
    renderedSlots()[0]?.click();
    (document.getElementById("name") as HTMLInputElement).value = "Ivan";
    (document.getElementById("email") as HTMLInputElement).value =
      "ivan@example.com";
    document
      .getElementById("booking-form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(100);

    expect(availabilityCalls).toBe(2);
    expect(
      document.getElementById("conflict-banner")?.classList.contains("hidden"),
    ).toBe(false);
    const { first, prev, next, last } = paginationButtons();
    expect(renderedSlots().length).toBe(24);
    expect(renderedSlots()[0]?.textContent).toBe(page1First);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);
    expect(document.querySelector(".slot.selected")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("при 409 и ошибке перезагрузки Доступности панель навигации скрывается", async () => {
    let availabilityCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u = requestUrl(url);
        if (u.includes("/public/bookings")) {
          return jsonResponse(
            { code: "Conflict", message: "Slot already booked" },
            409,
          );
        }
        if (u.includes("/availability")) {
          availabilityCalls += 1;
          return availabilityCalls === 1
            ? slotsResponse(60)
            : jsonResponse({ code: "Error", message: "boom" }, 500);
        }
        return eventTypesResponse();
      }),
    );
    await mountMain();

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    document.getElementById("slots-next")?.click();
    renderedSlots()[0]?.click();
    (document.getElementById("name") as HTMLInputElement).value = "Ivan";
    (document.getElementById("email") as HTMLInputElement).value =
      "ivan@example.com";
    document
      .getElementById("booking-form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(100);

    expect(availabilityCalls).toBe(2);
    expect(renderedSlots().length).toBe(0);
    expect(document.getElementById("time-slots")?.textContent).toContain(
      "API недоступно",
    );
    expect(
      document.getElementById("slots-pagination")?.classList.contains("hidden"),
    ).toBe(true);
    const { first, prev, next, last } = paginationButtons();
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(true);
    expect(last.disabled).toBe(true);
    vi.unstubAllGlobals();
  });

  it("безопасный вывод: HTML в title события отображается текстом, не разметкой", async () => {
    const json = (b: unknown, s = 200) =>
      new Response(JSON.stringify(b), {
        status: s,
        headers: { "Content-Type": "application/json" },
      });
    const payload = '<img src=x onerror="alert(1)">';
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        json([
          {
            id: "evt_x",
            ownerId: "owner_1",
            title: payload,
            slug: "xss-call",
            durationMinutes: 30,
            description: payload,
            status: "active",
            createdAt: "2026-01-10T10:00:00Z",
            updatedAt: "2026-01-10T10:00:00Z",
          },
        ]),
      ),
    );
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);

    const card = document.querySelector(".event-card");
    expect(card?.querySelector("img")).toBeNull();
    expect(card?.querySelector("h3")?.textContent).toBe(payload);
    expect(card?.textContent).toContain(payload);
    vi.unstubAllGlobals();
  });

  it("health-индикатор: ok при доступном API и down при ошибке", async () => {
    const json = (b: unknown, s = 200) =>
      new Response(JSON.stringify(b), {
        status: s,
        headers: { "Content-Type": "application/json" },
      });
    const okFetch = vi.fn(async (url: unknown) => {
      const u =
        typeof url === "string"
          ? url
          : String((url as { url?: string })?.url ?? url);
      if (u.includes("/health")) return json({ status: "ok" });
      return json([]);
    });

    vi.stubGlobal("fetch", okFetch);
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);
    const box = document.getElementById("health-status");
    expect(box?.classList.contains("health-ok")).toBe(true);
    expect(box?.textContent).toContain("ok");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => json([], 500)),
    );
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);
    const box2 = document.getElementById("health-status");
    expect(box2?.classList.contains("health-down")).toBe(true);
    expect(box2?.textContent).toContain("недоступно");
    vi.unstubAllGlobals();
  });

  it('клик "Выбрать время" скроллит к #event-types-section', async () => {
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(500);

    const cta = document.getElementById("cta-book") as HTMLAnchorElement;
    cta.click();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});
