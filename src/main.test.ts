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
      <section id="availability-section" class="hidden"><p id="availability-meta"></p><div id="slots-pagination" class="slots-pagination"><div class="slots-nav-side"><button type="button" class="slots-arrow" id="slots-first" disabled>«</button><button type="button" class="slots-arrow" id="slots-prev" disabled>‹</button></div><div id="time-slots" class="slots"></div><div class="slots-nav-side"><button type="button" class="slots-arrow" id="slots-next" disabled>›</button><button type="button" class="slots-arrow" id="slots-last" disabled>»</button></div></div></section>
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

  function slotsResponse(count: number): Response {
    const base = Date.UTC(2026, 11, 21, 6, 0, 0);
    const slots = Array.from({ length: count }, (_, i) => ({
      startAt: new Date(base + i * 30 * 60 * 1000).toISOString(),
      endAt: new Date(base + (i + 1) * 30 * 60 * 1000).toISOString(),
    }));
    return new Response(JSON.stringify(slots), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  function eventTypesResponse(): Response {
    return new Response(
      JSON.stringify([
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
      ]),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  it("пагинация слотов: по 24 на страницу, стрелки и двойные стрелки с границами", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u =
          typeof url === "string"
            ? url
            : String((url as { url?: string })?.url ?? url);
        if (u.includes("/availability")) return slotsResponse(60);
        return eventTypesResponse();
      }),
    );
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);

    const first = document.getElementById("slots-first") as HTMLButtonElement;
    const prev = document.getElementById("slots-prev") as HTMLButtonElement;
    const next = document.getElementById("slots-next") as HTMLButtonElement;
    const last = document.getElementById("slots-last") as HTMLButtonElement;
    const slots = () => document.querySelectorAll("#time-slots .slot");

    expect(slots().length).toBe(24);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);
    const page1First = slots()[0]?.textContent;

    next.click();
    expect(slots().length).toBe(24);
    expect(first.disabled).toBe(false);
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);
    expect(slots()[0]?.textContent).not.toBe(page1First);

    last.click();
    expect(slots().length).toBe(12);
    expect(first.disabled).toBe(false);
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(true);
    expect(last.disabled).toBe(true);

    prev.click();
    expect(slots().length).toBe(24);
    expect(next.disabled).toBe(false);
    expect(last.disabled).toBe(false);

    first.click();
    expect(slots().length).toBe(24);
    expect(slots()[0]?.textContent).toBe(page1First);
    expect(first.disabled).toBe(true);
    expect(prev.disabled).toBe(true);

    expect(
      document.getElementById("slots-pagination")?.classList,
    ).not.toContain("hidden");
    vi.unstubAllGlobals();
  });

  it("«Выбрать другое время» возвращает на страницу выбранного слота", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        const u =
          typeof url === "string"
            ? url
            : String((url as { url?: string })?.url ?? url);
        if (u.includes("/public/bookings")) {
          return new Response(
            JSON.stringify({
              id: "booking_1",
              eventTypeId: "evt_1",
              ownerId: "owner_1",
              attendee: { name: "Ivan", email: "ivan@example.com" },
              startAt: "2026-12-22T03:00:00.000Z",
              endAt: "2026-12-22T03:30:00.000Z",
              timezone: "Europe/Moscow",
              status: "confirmed",
              createdAt: "2026-12-20T00:00:00Z",
            }),
            { status: 201, headers: { "Content-Type": "application/json" } },
          );
        }
        if (u.includes("/availability")) return slotsResponse(60);
        return eventTypesResponse();
      }),
    );
    vi.resetModules();
    setupDom();
    Element.prototype.scrollIntoView = vi.fn();
    await import("./main");
    await vi.advanceTimersByTimeAsync(100);

    document.querySelector<HTMLElement>(".event-card")?.click();
    await vi.advanceTimersByTimeAsync(100);
    document.getElementById("slots-next")?.click();

    const page2First =
      document.querySelector<HTMLElement>("#time-slots .slot")?.textContent;
    const slot = document.querySelectorAll<HTMLElement>("#time-slots .slot")[5];
    slot.click();
    document.getElementById("back-to-slots")?.click();

    expect(
      document
        .getElementById("availability-section")
        ?.classList.contains("hidden"),
    ).toBe(false);
    expect(document.querySelectorAll("#time-slots .slot").length).toBe(24);
    expect(
      document.querySelector<HTMLElement>("#time-slots .slot")?.textContent,
    ).toBe(page2First);
    expect(document.querySelector(".slot.selected")).toBe(slot);

    // после успешного бронирования список сбрасывается на первую страницу,
    // но «Выбрать другое время» снова открывает страницу выбранного слота
    slot.click();
    (document.getElementById("name") as HTMLInputElement).value = "Ivan";
    (document.getElementById("email") as HTMLInputElement).value =
      "ivan@example.com";
    document
      .getElementById("booking-form")
      ?.dispatchEvent(new Event("submit", { cancelable: true }));
    await vi.advanceTimersByTimeAsync(100);
    document.getElementById("back-to-slots")?.click();

    expect(document.querySelectorAll("#time-slots .slot").length).toBe(24);
    expect(
      document.querySelector<HTMLElement>("#time-slots .slot")?.textContent,
    ).toBe(page2First);
    expect(document.querySelector("#time-slots .slot.selected")).toBeTruthy();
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
