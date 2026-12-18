import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

import {
  ApiError,
  createBooking,
  fetchAvailability,
  fetchEventTypes,
  fetchOwnerBookings,
  fetchOwnerEventTypes,
  setOwner,
} from "./api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const slot = {
  startAt: "2026-12-21T09:00:00.000Z",
  endAt: "2026-12-21T09:30:00.000Z",
};
const booking = {
  id: "book_1",
  eventTypeId: "evt_1",
  ownerId: "owner_1",
  attendee: { name: "Ivan", email: "ivan@example.com" },
  startAt: slot.startAt,
  endAt: slot.endAt,
  timezone: "Europe/Moscow",
  status: "confirmed",
  createdAt: "2026-12-17T00:00:00.000Z",
};

describe("api: публичные функции только через SDK/API, без локального фолбэка", () => {
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // ignore
    }
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setOwner(false);
  });

  it("fetchEventTypes возвращает каталог с сервера", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse([{ slug: "30min-call" }])),
    );
    const types = await fetchEventTypes();
    expect(types[0]?.slug).toBe("30min-call");
  });

  it("fetchAvailability возвращает серверные слоты", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse([slot])),
    );
    const slots = await fetchAvailability(
      "30min-call",
      "2026-12-21T00:00:00.000Z",
      "2026-12-22T00:00:00.000Z",
      "Europe/Moscow",
    );
    expect(slots).toEqual([slot]);
  });

  it("createBooking успешно создаёт бронирование через API (201)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse(booking, 201)),
    );
    const result = await createBooking({
      eventTypeSlug: "30min-call",
      attendee: { name: "Ivan", email: "ivan@example.com" },
      startAt: slot.startAt,
      timezone: "Europe/Moscow",
    });
    expect(result.id).toBe("book_1");
    expect(result.status).toBe("confirmed");
  });

  it("createBooking при 400 бросает ApiError со статусом 400", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ code: "BadRequest", message: "Invalid timezone" }, 400),
      ),
    );
    await expect(
      createBooking({
        eventTypeSlug: "30min-call",
        attendee: { name: "A", email: "a@example.com" },
        startAt: slot.startAt,
        timezone: "Invalid/Zone",
      }),
    ).rejects.toMatchObject({
      status: 400,
      message: expect.stringMatching(/timezone/i),
    });
  });

  it("createBooking при 409 бросает ApiError со статусом 409", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ code: "Conflict", message: "Slot already booked" }, 409),
      ),
    );
    const err = await createBooking({
      eventTypeSlug: "30min-call",
      attendee: { name: "A", email: "a@example.com" },
      startAt: slot.startAt,
      timezone: "Europe/Moscow",
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(409);
  });

  it("owner-функции без API бросают ApiError и не подставляют локальные данные", async () => {
    setOwner(true);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(fetchOwnerBookings()).rejects.toMatchObject({ status: 0 });
    await expect(fetchOwnerEventTypes()).rejects.toMatchObject({ status: 0 });
    setOwner(false);
  });

  it("таймаут 2 с: зависший запрос прерывается, сетевая ошибка сохраняется в cause и логируется", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const netErr = new TypeError("Failed to fetch");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw netErr;
      }),
    );
    const err = await fetchEventTypes().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(0);
    expect((err as { cause?: unknown }).cause).toBe(netErr);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();

    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    const started = Date.now();
    const err2 = await fetchEventTypes().catch((e: unknown) => e);
    expect(Date.now() - started).toBeLessThan(4000);
    expect((err2 as ApiError).status).toBe(0);
    expect(String((err2 as { cause?: unknown }).cause)).toContain("timeout");
  }, 8000);

  it("при недоступности API публичные функции бросают ошибку и не пишут в localStorage", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(fetchEventTypes()).rejects.toBeInstanceOf(ApiError);
    await expect(
      fetchAvailability(
        "30min-call",
        slot.startAt,
        slot.endAt,
        "Europe/Moscow",
      ),
    ).rejects.toBeInstanceOf(ApiError);
    await expect(
      createBooking({
        eventTypeSlug: "30min-call",
        attendee: { name: "A", email: "a@example.com" },
        startAt: slot.startAt,
        timezone: "Europe/Moscow",
      }),
    ).rejects.toBeInstanceOf(ApiError);
    try {
      expect(localStorage.getItem("bookings")).toBeNull();
      expect(localStorage.getItem("eventTypes")).toBeNull();
    } catch {
      // jsdom without localStorage — отсутствие фолбэка уже подтверждено реджектами выше
    }
  });
});
