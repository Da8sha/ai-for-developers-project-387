// @vitest-environment node
import type { Server } from "node:http";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createApp } from "./app.js";
import { bookings } from "./store.js";

let server: Server;
let base: string;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((r) => server.once("listening", r));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("no port");
  base = `http://127.0.0.1:${addr.port}/api`;
});

afterAll(async () => {
  await new Promise<void>((r) => server.close(() => r()));
});

beforeEach(() => {
  bookings.splice(0, bookings.length);
});

async function req(
  method: string,
  path: string,
  body?: unknown,
  owner = false,
) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(owner ? { Authorization: "Bearer mock-owner" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

function payload(
  slug: string,
  startAt: string,
  name: string,
  email: string,
  timezone = "Europe/Moscow",
) {
  return { eventTypeSlug: slug, attendee: { name, email }, startAt, timezone };
}

describe("GET /health (HealthStatus)", () => {
  it("GET /api/health → 200 { status: 'ok' }", async () => {
    const res = await req("GET", "/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("GET /health (корень) → 200 { status: 'ok' }", async () => {
    const rootBase = base.replace(/\/api$/, "");
    const res = await fetch(`${rootBase}/health`);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ status: "ok" });
  });
});

describe("п.1.4 конфликт: защита на стороне сервера", () => {
  it("каталог через API, гость 1 → 201, гость 2 пересечение → 409, второй записи нет, владелец видит 1", async () => {
    const catalog = await req("GET", "/public/event-types");
    expect(catalog.status).toBe(200);
    expect(
      catalog.body.some((e: { slug: string }) => e.slug === "30min-call"),
    ).toBe(true);

    const now = new Date().toISOString();
    const to = new Date(Date.now() + 15 * 864e5).toISOString();
    const av = await req(
      "GET",
      `/public/event-types/30min-call/availability?from=${now}&to=${to}&timezone=Europe/Moscow`,
    );
    expect(av.status).toBe(200);
    const slot = av.body[0];
    expect(slot).toBeTruthy();

    const first = await req(
      "POST",
      "/public/bookings",
      payload("30min-call", slot.startAt, "Ivan", "ivan@example.com"),
    );
    expect(first.status).toBe(201);
    expect(first.body.status).toBe("confirmed");

    // тот же старт
    const secondSame = await req(
      "POST",
      "/public/bookings",
      payload("30min-call", slot.startAt, "Petr", "petr@example.com"),
    );
    expect(secondSame.status).toBe(409);
    expect(secondSame.body.code).toBe("Conflict");

    // частичное пересечение: +15 мин внутри 30-мин брони
    const overlapStart = new Date(
      new Date(slot.startAt).getTime() + 15 * 60_000,
    ).toISOString();
    const secondOverlap = await req(
      "POST",
      "/public/bookings",
      payload("30min-call", overlapStart, "Petr", "petr@example.com"),
    );
    expect(secondOverlap.status).toBe(409);

    // пересечение по ownerId через другой тип встречи
    const other = await req(
      "POST",
      "/public/bookings",
      payload("60min-consult", slot.startAt, "Petr", "petr@example.com"),
    );
    expect(other.status).toBe(409);

    const owned = await req("GET", "/owner/bookings", undefined, true);
    expect(owned.status).toBe(200);
    expect(owned.body.total).toBe(1);
    expect(owned.body.items[0].id).toBe(first.body.id);
    expect(owned.body.items[0].attendee.email).toBe("ivan@example.com");
  });

  it("два параллельных запроса на один слот: один 201, один 409, одна запись", async () => {
    const now = new Date().toISOString();
    const to = new Date(Date.now() + 15 * 864e5).toISOString();
    const av = await req(
      "GET",
      `/public/event-types/30min-call/availability?from=${now}&to=${to}&timezone=UTC`,
    );
    const slot = av.body[0];
    const [a, b] = await Promise.all([
      req(
        "POST",
        "/public/bookings",
        payload("30min-call", slot.startAt, "A", "a@example.com"),
      ),
      req(
        "POST",
        "/public/bookings",
        payload("30min-call", slot.startAt, "B", "b@example.com"),
      ),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const owned = await req("GET", "/owner/bookings", undefined, true);
    expect(owned.body.total).toBe(1);
  });

  it("невалидная таймзона / слот вне сетки → 400, запись не создаётся", async () => {
    const badTz = await req(
      "POST",
      "/public/bookings",
      payload(
        "30min-call",
        "2026-12-21T09:00:00.000Z",
        "A",
        "a@example.com",
        "Invalid/Zone",
      ),
    );
    expect(badTz.status).toBe(400);
    const offGrid = await req(
      "POST",
      "/public/bookings",
      payload("30min-call", "2026-12-21T09:07:00.000Z", "A", "a@example.com"),
    );
    expect(offGrid.status).toBe(400);
    const owned = await req("GET", "/owner/bookings", undefined, true);
    expect(owned.body.total).toBe(0);
  });

  it("успешное создание: все поля ответа и списка владельца совпадают", async () => {
    const av = await req(
      "GET",
      `/public/event-types/60min-consult/availability?from=${new Date().toISOString()}&to=${new Date(Date.now() + 15 * 864e5).toISOString()}&timezone=Europe/Moscow`,
    );
    const slot = av.body[0];
    const created = await req(
      "POST",
      "/public/bookings",
      payload("60min-consult", slot.startAt, "Ivan", "ivan@example.com"),
    );
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      eventTypeId: "evt_2",
      ownerId: "owner_1",
      attendee: { name: "Ivan", email: "ivan@example.com" },
      startAt: slot.startAt,
      timezone: "Europe/Moscow",
      status: "confirmed",
    });
    expect(created.body.id).toBeTruthy();
    expect(new Date(created.body.createdAt).getTime()).not.toBeNaN();
    expect(
      new Date(created.body.endAt).getTime() -
        new Date(created.body.startAt).getTime(),
    ).toBe(60 * 60_000);

    const owned = await req("GET", "/owner/bookings", undefined, true);
    expect(owned.body.total).toBe(1);
    expect(owned.body.items[0]).toEqual(created.body);
  });

  it("некорректные входные данные → 400, записи не создаются; неизвестный slug → 404", async () => {
    const av = await req(
      "GET",
      `/public/event-types/30min-call/availability?from=${new Date().toISOString()}&to=${new Date(Date.now() + 15 * 864e5).toISOString()}&timezone=UTC`,
    );
    const startAt = av.body[0].startAt;
    const base = payload("30min-call", startAt, "A", "a@example.com");
    const { timezone: _tz, ...noTz } = base;
    const { attendee: _a, ...noAttendee } = base;
    const cases: Array<[string, unknown]> = [
      ["нет timezone", noTz],
      ["нет attendee", noAttendee],
      ["пустое тело", {}],
      ["пустое имя", payload("30min-call", startAt, "", "a@example.com")],
      [
        "имя из пробелов",
        payload("30min-call", startAt, "  ", "a@example.com"),
      ],
      ["пустой email", payload("30min-call", startAt, "A", "")],
      ["email без @", payload("30min-call", startAt, "A", "not-an-email")],
      ["email без точки", payload("30min-call", startAt, "A", "a@localhost")],
      [
        "невалидный startAt",
        payload("30min-call", "not-a-date", "A", "a@example.com"),
      ],
    ];
    for (const [name, body] of cases) {
      const res = await req("POST", "/public/bookings", body);
      expect(res.status, name).toBe(400);
      expect(res.body.code, name).toBe("BadRequest");
    }
    const unknown = await req(
      "POST",
      "/public/bookings",
      payload("no-such-type", startAt, "A", "a@example.com"),
    );
    expect(unknown.status).toBe(404);
    const owned = await req("GET", "/owner/bookings", undefined, true);
    expect(owned.body.total).toBe(0);
  });

  it("частичные пересечения разной длительности → 409, второй записи нет; стык без перекрытия → 201", async () => {
    const av = await req(
      "GET",
      `/public/event-types/30min-call/availability?from=${new Date().toISOString()}&to=${new Date(Date.now() + 15 * 864e5).toISOString()}&timezone=Europe/Moscow`,
    );
    // Слот в 11:00 MSK: середина рабочего дня, чтобы T-30 и T+15 с длительностью
    // 60 мин попадали в сетку 09:00–18:00 в любое время суток (index 8 вечером
    // пятницы — это уже ~17:00, и 60-мин встреча с T+15 не помещается до 18:00).
    const slot11 = av.body.find(
      (s: { startAt: string }) =>
        new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          hour12: false,
          timeZone: "Europe/Moscow",
        }).format(new Date(s.startAt)) === "11",
    );
    expect(slot11, "слот 11:00 MSK в availability").toBeTruthy();
    const t = new Date(slot11.startAt).getTime();
    const at = (min: number) => new Date(t + min * 60_000).toISOString();

    const first = await req(
      "POST",
      "/public/bookings",
      payload("30min-call", at(0), "Ivan", "ivan@example.com"),
    );
    expect(first.status).toBe(201);

    const conflicts: Array<[string, unknown]> = [
      [
        "«хвост»: 60 мин с T+15",
        payload("60min-consult", at(15), "Petr", "petr@example.com"),
      ],
      [
        "«голова»: 60 мин с T-30",
        payload("60min-consult", at(-30), "Petr", "petr@example.com"),
      ],
      [
        "вложенная: 15 мин внутри 30-мин",
        payload("15min-intro", at(15), "Petr", "petr@example.com"),
      ],
    ];
    for (const [name, body] of conflicts) {
      const res = await req("POST", "/public/bookings", body);
      expect(res.status, name).toBe(409);
      expect(res.body.code, name).toBe("Conflict");
      const owned = await req("GET", "/owner/bookings", undefined, true);
      expect(owned.body.total, name).toBe(1);
      expect(owned.body.items[0].id, name).toBe(first.body.id);
      expect(
        owned.body.items.some(
          (b: { attendee: { email: string } }) =>
            b.attendee.email === "petr@example.com",
        ),
        name,
      ).toBe(false);
    }

    const adjacent = await req(
      "POST",
      "/public/bookings",
      payload("15min-intro", at(-15), "Petr", "petr@example.com"),
    );
    expect(adjacent.status).toBe(201);
    const owned = await req("GET", "/owner/bookings", undefined, true);
    expect(owned.body.total).toBe(2);
  });
});

function seedBookings(count: number): void {
  bookings.push(
    ...Array.from({ length: count }, (_, i) => ({
      id: `book_${String(i).padStart(3, "0")}`,
      eventTypeId: "evt_1",
      ownerId: "owner_1",
      attendee: { name: `Guest ${i}`, email: `guest${i}@example.com` },
      startAt: new Date(Date.UTC(2027, 0, 4, 9, 0, i)).toISOString(),
      endAt: new Date(Date.UTC(2027, 0, 4, 9, 30, i)).toISOString(),
      timezone: "Europe/Moscow",
      status: "confirmed" as const,
      createdAt: "2026-12-20T00:00:00Z",
    })),
  );
}

describe("GET /owner/bookings: пагинация и некорректные page/pageSize", () => {
  it("отрицательные и нулевые pageSize не сужают выдачу: используется размер страницы по умолчанию", async () => {
    seedBookings(5);
    const expectedIds = [
      "book_000",
      "book_001",
      "book_002",
      "book_003",
      "book_004",
    ];
    for (const query of ["pageSize=-5", "pageSize=0"]) {
      const res = await req(
        "GET",
        `/owner/bookings?page=1&${query}`,
        undefined,
        true,
      );
      expect(res.status, query).toBe(200);
      expect(res.body.total, query).toBe(5);
      expect(
        res.body.items.map((b: { id: string }) => b.id),
        query,
      ).toEqual(expectedIds);
    }
  });

  it("отрицательный, нулевой и нечисловой page трактуются как первая страница", async () => {
    seedBookings(5);
    for (const page of ["-1", "0", "abc"]) {
      const res = await req(
        "GET",
        `/owner/bookings?page=${page}&pageSize=2`,
        undefined,
        true,
      );
      expect(res.status, page).toBe(200);
      expect(res.body.total, page).toBe(5);
      expect(
        res.body.items.map((b: { id: string }) => b.id),
        page,
      ).toEqual(["book_000", "book_001"]);
    }
  });

  it("нечисловой pageSize трактуется как размер по умолчанию, а pageSize сверх предела ограничивается", async () => {
    seedBookings(105);

    const nonNumeric = await req(
      "GET",
      "/owner/bookings?page=1&pageSize=abc",
      undefined,
      true,
    );
    expect(nonNumeric.status).toBe(200);
    expect(nonNumeric.body.total).toBe(105);
    expect(nonNumeric.body.items).toHaveLength(20);

    const capped = await req(
      "GET",
      "/owner/bookings?page=1&pageSize=1000",
      undefined,
      true,
    );
    expect(capped.status).toBe(200);
    expect(capped.body.total).toBe(105);
    expect(capped.body.items).toHaveLength(100);
  });
});
