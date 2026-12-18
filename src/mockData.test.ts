import { describe, it, expect, beforeEach } from "vitest";

import {
  bookings,
  clearBookings,
  eventTypes,
  generateTimeSlots,
  getAnchor,
  getBookingWindow,
  hasOverlap,
  resetEventTypes,
} from "./mockData";

describe("mockData: generateTimeSlots / booking window", () => {
  beforeEach(() => {
    resetEventTypes();
    clearBookings();
    try {
      localStorage.clear();
    } catch {
      // ignore - jsdom may not have localStorage
    }
  });

  it("генерирует слоты 09-18 MSK пн-пт шаг 15 мин", () => {
    // fixed monday 2026-01-19 08:00 UTC -> still before 18:00 MSK
    const now = new Date("2026-01-19T06:00:00Z");
    const slots = generateTimeSlots(30, { now, limit: 100 });
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) {
      const start = new Date(s.startAt);
      const end = new Date(s.endAt);
      expect(end.getTime() - start.getTime()).toBe(30 * 60_000);
      // start minute divisible by 15
      const wall = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Moscow",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(start);
      const minute = Number(wall.split(":")[1]);
      expect([0, 15, 30, 45]).toContain(minute);
    }
  });

  it("не генерирует слоты в выходные", () => {
    // Saturday
    const now = new Date("2026-01-17T06:00:00Z");
    const slots = generateTimeSlots(15, {
      now,
      from: "2026-01-17T00:00:00Z",
      to: "2026-01-18T00:00:00Z",
      limit: 500,
    });
    expect(slots).toEqual([]);
  });

  it("окно = [now, anchor+14д)", () => {
    const now = new Date("2026-01-19T10:00:00Z");
    const { start, end, anchor } = getBookingWindow(now);
    expect(start).toEqual(now);
    expect(end.getTime() - anchor.getTime()).toBe(14 * 24 * 60 * 60 * 1000);
    expect(getAnchor(now).getTime()).toBe(anchor.getTime());
  });

  it("from/to клипаются к окну", () => {
    const now = new Date("2026-01-19T10:00:00Z");
    const { end } = getBookingWindow(now);
    const slots = generateTimeSlots(15, {
      now,
      from: new Date(end.getTime() + 24 * 60 * 60 * 1000).toISOString(),
      to: new Date(end.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      limit: 100,
    });
    expect(slots).toEqual([]);
  });

  it("hasOverlap детектит пересечение по ownerId", () => {
    bookings.push({
      id: "b1",
      eventTypeId: "evt_1",
      ownerId: "owner_1",
      attendee: { name: "A", email: "a@example.com" },
      startAt: "2026-01-20T07:00:00Z",
      endAt: "2026-01-20T07:30:00Z",
      timezone: "Europe/Moscow",
      status: "confirmed",
      createdAt: new Date().toISOString(),
    });
    expect(
      hasOverlap("owner_1", "2026-01-20T07:15:00Z", "2026-01-20T07:45:00Z"),
    ).toBe(true);
    expect(
      hasOverlap("owner_1", "2026-01-20T08:00:00Z", "2026-01-20T08:30:00Z"),
    ).toBe(false);
    expect(
      hasOverlap("owner_2", "2026-01-20T07:15:00Z", "2026-01-20T07:45:00Z"),
    ).toBe(false);
    expect(eventTypes.length).toBeGreaterThan(0);
  });
});
