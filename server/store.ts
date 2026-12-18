import type { Booking, EventType, TimeSlot } from "../src/types.js";

export const OWNER_TIMEZONE = "Europe/Moscow";
export const OWNER_WORK_START_MINUTES = 9 * 60;
export const OWNER_WORK_END_MINUTES = 18 * 60;
export const SLOT_STEP_MINUTES = 15;
export const BOOKING_WINDOW_DAYS = 14;

const DEFAULT_EVENT_TYPES: EventType[] = [
  {
    id: "evt_1",
    ownerId: "owner_1",
    title: "30 мин звонок",
    description: "Быстрый созвон для знакомства и обсуждения задачи",
    slug: "30min-call",
    durationMinutes: 30,
    status: "active",
    createdAt: "2026-01-10T10:00:00Z",
    updatedAt: "2026-01-10T10:00:00Z",
  },
  {
    id: "evt_2",
    ownerId: "owner_1",
    title: "60 мин консультация",
    description: "Глубокий разбор проекта, архитектуры и плана работ",
    slug: "60min-consult",
    durationMinutes: 60,
    status: "active",
    createdAt: "2026-01-12T10:00:00Z",
    updatedAt: "2026-01-12T10:00:00Z",
  },
  {
    id: "evt_3",
    ownerId: "owner_1",
    title: "15 мин интро",
    description: "Короткое интро — познакомимся и сверим ожидания",
    slug: "15min-intro",
    durationMinutes: 15,
    status: "active",
    createdAt: "2026-01-15T10:00:00Z",
    updatedAt: "2026-01-15T10:00:00Z",
  },
];

export const eventTypes: EventType[] = [
  ...DEFAULT_EVENT_TYPES.map((e) => ({ ...e })),
];
export const bookings: Booking[] = [];

export function slugify(title: string): string {
  let s = title
    .toLowerCase()
    .trim()
    .replace(/ё/g, "е")
    .replace(/[^a-z0-9а-я]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-+/g, "-");
  s = s
    .replace(/[а-я]+/g, (m) =>
      m
        .split("")
        .map(() => "-")
        .join(""),
    )
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!s) s = `event-${Math.random().toString(36).slice(2, 6)}`;
  s = s
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!s) s = `event-${Math.random().toString(36).slice(2, 6)}`;
  return s.slice(0, 64);
}

function validateEventTypeInput(input: {
  title: string;
  slug: string;
  durationMinutes: number;
}): void {
  if (!input.title || input.title.trim().length === 0)
    throw new Error("Название обязательно");
  if (input.title.trim().length > 100)
    throw new Error("Название до 100 символов");
  if (!input.slug || !/^[a-z0-9-]{1,64}$/.test(input.slug))
    throw new Error("Slug: 1-64 символа a-z 0-9 -");
  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < 5 ||
    input.durationMinutes > 480
  )
    throw new Error("Длительность 5..480 минут");
}

export function createEventType(input: {
  title: string;
  description?: string;
  slug: string;
  durationMinutes: number;
}): EventType {
  const title = input.title.trim();
  const slug = input.slug.trim().toLowerCase();
  const durationMinutes = input.durationMinutes;
  validateEventTypeInput({ title, slug, durationMinutes });
  if (eventTypes.some((e) => e.slug === slug))
    throw new Error("Slug already exists");
  const now = new Date().toISOString();
  const et: EventType = {
    id: `evt_${Math.random().toString(36).slice(2, 8)}`,
    ownerId: "owner_1",
    title,
    description: input.description?.trim() || undefined,
    slug,
    durationMinutes,
    status: "active",
    createdAt: now,
    updatedAt: now,
  };
  eventTypes.push(et);
  return et;
}

export function updateEventType(
  id: string,
  patch: {
    title?: string;
    description?: string;
    slug?: string;
    durationMinutes?: number;
  },
): EventType {
  const et = eventTypes.find((e) => e.id === id);
  if (!et) throw new Error("Event type not found");
  const nextTitle = patch.title !== undefined ? patch.title.trim() : et.title;
  const nextSlug =
    patch.slug !== undefined ? patch.slug.trim().toLowerCase() : et.slug;
  const nextDuration = patch.durationMinutes ?? et.durationMinutes;
  const nextDescription =
    patch.description !== undefined
      ? patch.description.trim() || undefined
      : et.description;
  validateEventTypeInput({
    title: nextTitle,
    slug: nextSlug,
    durationMinutes: nextDuration,
  });
  if (nextSlug !== et.slug && eventTypes.some((e) => e.slug === nextSlug))
    throw new Error("Slug already exists");
  et.title = nextTitle;
  et.slug = nextSlug;
  et.durationMinutes = nextDuration;
  et.description = nextDescription;
  et.updatedAt = new Date().toISOString();
  return et;
}

export function deleteEventType(id: string): void {
  const idx = eventTypes.findIndex((e) => e.id === id);
  if (idx === -1) throw new Error("Event type not found");
  eventTypes.splice(idx, 1);
}

export function isOverlapping(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return aStart < bEnd && aEnd > bStart;
}

export function hasOverlap(
  ownerId: string,
  startAt: string,
  endAt: string,
): boolean {
  const s = new Date(startAt).getTime();
  const e = new Date(endAt).getTime();
  return bookings.some(
    (b) =>
      b.ownerId === ownerId &&
      b.status === "confirmed" &&
      isOverlapping(
        s,
        e,
        new Date(b.startAt).getTime(),
        new Date(b.endAt).getTime(),
      ),
  );
}

export function addBooking(booking: Booking): void {
  bookings.push(booking);
}

export function cancelBooking(id: string): Booking {
  const b = bookings.find((x) => x.id === id);
  if (!b) throw new Error("Booking not found");
  b.status = "cancelled";
  return b;
}

function getWallParts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hour12: false,
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

export function wallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  let utcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  for (let i = 0; i < 4; i++) {
    const parts = getWallParts(new Date(utcMs), timeZone);
    const currentMs = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
    );
    const targetMs = Date.UTC(year, month - 1, day, hour, minute, 0);
    const delta = targetMs - currentMs;
    if (delta === 0) break;
    utcMs += delta;
  }
  return new Date(utcMs);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function getAnchor(now: Date): Date {
  const parts = getWallParts(now, OWNER_TIMEZONE);
  let anchor = wallTimeToUtc(
    parts.year,
    parts.month,
    parts.day,
    18,
    0,
    OWNER_TIMEZONE,
  );
  if (now >= anchor) {
    const utcMidnight = wallTimeToUtc(
      parts.year,
      parts.month,
      parts.day,
      0,
      0,
      OWNER_TIMEZONE,
    );
    const nextDayUtc = addDays(utcMidnight, 1);
    const nextParts = getWallParts(nextDayUtc, OWNER_TIMEZONE);
    anchor = wallTimeToUtc(
      nextParts.year,
      nextParts.month,
      nextParts.day,
      18,
      0,
      OWNER_TIMEZONE,
    );
  }
  return anchor;
}

export function getBookingWindow(now = new Date()) {
  const anchor = getAnchor(now);
  const end = addDays(anchor, BOOKING_WINDOW_DAYS);
  return { start: now, end, anchor };
}

function isWeekend(y: number, m: number, d: number): boolean {
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 || dow === 6;
}

export interface GenerateSlotsOptions {
  from?: string;
  to?: string;
  timezone?: string;
  now?: Date;
  limit?: number;
}

export function generateTimeSlots(
  durationMinutes: number,
  opts: GenerateSlotsOptions | number = {},
): TimeSlot[] {
  let options: GenerateSlotsOptions;
  if (typeof opts === "number") options = { now: new Date() };
  else options = opts;
  const now = options.now ?? new Date();
  const limit = options.limit ?? 24;
  const { start: windowStart, end: windowEnd } = getBookingWindow(now);
  let effectiveFrom = windowStart;
  let effectiveTo = windowEnd;
  if (options.from) {
    const d = new Date(options.from);
    if (!isNaN(d.getTime()))
      effectiveFrom = new Date(Math.max(windowStart.getTime(), d.getTime()));
    if (effectiveFrom < now) effectiveFrom = now;
  }
  if (options.to) {
    const d = new Date(options.to);
    if (!isNaN(d.getTime()) && d < effectiveTo) effectiveTo = d;
  }
  if (effectiveFrom < windowStart) effectiveFrom = windowStart;
  if (effectiveFrom < now) effectiveFrom = now;
  if (effectiveTo > windowEnd) effectiveTo = windowEnd;
  if (effectiveFrom >= effectiveTo) return [];
  const slots: TimeSlot[] = [];
  const startParts = getWallParts(effectiveFrom, OWNER_TIMEZONE);
  let cursorUtc = wallTimeToUtc(
    startParts.year,
    startParts.month,
    startParts.day,
    0,
    0,
    OWNER_TIMEZONE,
  );
  for (let dayIter = 0; dayIter < 30; dayIter++) {
    const wall = getWallParts(cursorUtc, OWNER_TIMEZONE);
    const y = wall.year;
    const m = wall.month;
    const d = wall.day;
    const dayMidnightUtc = wallTimeToUtc(y, m, d, 0, 0, OWNER_TIMEZONE);
    if (dayMidnightUtc >= effectiveTo) break;
    if (!isWeekend(y, m, d)) {
      for (
        let minutes = OWNER_WORK_START_MINUTES;
        minutes < OWNER_WORK_END_MINUTES;
        minutes += SLOT_STEP_MINUTES
      ) {
        const hour = Math.floor(minutes / 60);
        const minute = minutes % 60;
        if (minutes + durationMinutes > OWNER_WORK_END_MINUTES) break;
        const startUtc = wallTimeToUtc(y, m, d, hour, minute, OWNER_TIMEZONE);
        if (startUtc < effectiveFrom) continue;
        if (startUtc >= effectiveTo) continue;
        if (startUtc < now) continue;
        const endUtc = new Date(startUtc.getTime() + durationMinutes * 60_000);
        if (endUtc > effectiveTo) continue;
        slots.push({
          startAt: startUtc.toISOString(),
          endAt: endUtc.toISOString(),
        });
        if (slots.length >= limit) return slots;
      }
    }
    const nextDayMidnight = addDays(dayMidnightUtc, 1);
    if (nextDayMidnight.getTime() === cursorUtc.getTime()) break;
    cursorUtc = nextDayMidnight;
  }
  return slots;
}
