import fs from "node:fs";
import path from "node:path";

import cors from "cors";
import express from "express";

import {
  bookings,
  eventTypes,
  createEventType,
  updateEventType,
  deleteEventType,
  generateTimeSlots,
  hasOverlap,
  addBooking,
  cancelBooking,
} from "./store.js";

const OWNER_TOKEN = "mock-owner";
const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function parsePositiveInt(value: unknown, fallback: number): number {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

function auth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  const header = req.headers.authorization;
  if (header !== `Bearer ${OWNER_TOKEN}`) {
    res.status(401).json({ code: "Unauthorized", message: "Только владелец" });
    return;
  }
  next();
}

function validateTimezone(tz: string): void {
  Intl.DateTimeFormat(undefined, { timeZone: tz });
}

export function createApp(): express.Express {
  const app = express();
  app.use(cors());
  app.use(express.json());

  const router = express.Router();

  // Public: catalog (only active event types)
  router.get("/public/event-types", (_req, res) => {
    res.json(eventTypes.filter((e) => e.status === "active"));
  });

  // Public: get event type by slug
  router.get("/public/event-types/:slug", (req, res) => {
    const et = eventTypes.find((e) => e.slug === req.params.slug);
    if (!et)
      return res
        .status(404)
        .json({ code: "NotFound", message: "Event type not found" });
    res.json(et);
  });

  // Public: availability
  router.get("/public/event-types/:slug/availability", (req, res) => {
    const et = eventTypes.find((e) => e.slug === req.params.slug);
    if (!et)
      return res
        .status(404)
        .json({ code: "NotFound", message: "Event type not found" });
    const { from, to, timezone } = req.query as Record<string, string>;
    try {
      if (timezone) validateTimezone(timezone);
      if (from && isNaN(new Date(from).getTime()))
        throw new Error("Invalid from");
      if (to && isNaN(new Date(to).getTime())) throw new Error("Invalid to");
    } catch (e) {
      return res
        .status(400)
        .json({ code: "BadRequest", message: (e as Error).message });
    }
    const raw = generateTimeSlots(et.durationMinutes, {
      from,
      to,
      timezone,
      limit: 500,
    });
    const filtered = raw.filter(
      (slot) => !hasOverlap(et.ownerId, slot.startAt, slot.endAt),
    );
    res.json(filtered);
  });

  // Public: create booking
  router.post("/public/bookings", (req, res) => {
    const { eventTypeSlug, attendee, startAt, timezone } = req.body as {
      eventTypeSlug: string;
      attendee: { name: string; email: string };
      startAt: string;
      timezone: string;
    };
    if (!eventTypeSlug || !attendee || !startAt || !timezone)
      return res
        .status(400)
        .json({ code: "BadRequest", message: "Missing fields" });
    if (
      !attendee.name?.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attendee.email ?? "")
    )
      return res.status(400).json({
        code: "BadRequest",
        message: "Invalid attendee: name and valid email required",
      });
    const et = eventTypes.find((e) => e.slug === eventTypeSlug);
    if (!et)
      return res
        .status(404)
        .json({ code: "NotFound", message: "Event type not found" });
    try {
      validateTimezone(timezone);
    } catch {
      return res
        .status(400)
        .json({ code: "BadRequest", message: `Invalid timezone: ${timezone}` });
    }
    const start = new Date(startAt);
    if (isNaN(start.getTime()))
      return res
        .status(400)
        .json({ code: "BadRequest", message: "Invalid startAt" });
    const end = new Date(start.getTime() + et.durationMinutes * 60_000);

    const windowSlots = generateTimeSlots(et.durationMinutes, { limit: 500 });
    const isValidSlot = windowSlots.some(
      (s) => s.startAt === start.toISOString(),
    );
    if (!isValidSlot) {
      const probe = generateTimeSlots(et.durationMinutes, {
        from: new Date(start.getTime() - 24 * 60 * 60 * 1000).toISOString(),
        to: new Date(end.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        limit: 500,
      });
      if (!probe.some((s) => s.startAt === start.toISOString())) {
        return res.status(400).json({
          code: "BadRequest",
          message:
            "Slot not available: вне окна, сетки 15 мин или 09-18 MSK пн-пт",
        });
      }
    }

    if (hasOverlap(et.ownerId, start.toISOString(), end.toISOString())) {
      return res.status(409).json({
        code: "Conflict",
        message:
          "Slot already booked: пересекается с существующим бронированием",
      });
    }

    const booking = {
      id: `book_${Math.random().toString(36).slice(2, 8)}`,
      eventTypeId: et.id,
      ownerId: et.ownerId,
      attendee,
      startAt: start.toISOString(),
      endAt: end.toISOString(),
      timezone,
      status: "confirmed" as const,
      createdAt: new Date().toISOString(),
    };
    if (hasOverlap(booking.ownerId, booking.startAt, booking.endAt)) {
      return res
        .status(409)
        .json({ code: "Conflict", message: "Slot already booked" });
    }
    addBooking(booking);
    res.status(201).json(booking);
  });

  // Owner: event types
  router.get("/owner/event-types", auth, (_req, res) => res.json(eventTypes));
  router.post("/owner/event-types", auth, (req, res) => {
    try {
      const et = createEventType(req.body);
      res.status(201).json(et);
    } catch (e) {
      res
        .status(400)
        .json({ code: "BadRequest", message: (e as Error).message });
    }
  });
  router.get("/owner/event-types/:eventTypeId", auth, (req, res) => {
    const et = eventTypes.find((e) => e.id === req.params.eventTypeId);
    if (!et)
      return res
        .status(404)
        .json({ code: "NotFound", message: "Event type not found" });
    res.json(et);
  });
  router.patch("/owner/event-types/:eventTypeId", auth, (req, res) => {
    try {
      const et = updateEventType(req.params.eventTypeId, req.body);
      res.json(et);
    } catch (e) {
      const msg = (e as Error).message;
      const status = msg === "Event type not found" ? 404 : 400;
      res.status(status).json({
        code: status === 404 ? "NotFound" : "BadRequest",
        message: msg,
      });
    }
  });
  router.delete("/owner/event-types/:eventTypeId", auth, (req, res) => {
    try {
      deleteEventType(req.params.eventTypeId);
      res.status(204).send();
    } catch (e) {
      res.status(404).json({ code: "NotFound", message: (e as Error).message });
    }
  });

  // Owner: bookings
  router.get("/owner/bookings", auth, (req, res) => {
    const { status, from, to, page, pageSize } = req.query as Record<
      string,
      string
    >;
    let filtered = [...bookings];
    if (status) filtered = filtered.filter((b) => b.status === status);
    if (from) {
      const f = new Date(from).getTime();
      if (!isNaN(f))
        filtered = filtered.filter((b) => new Date(b.startAt).getTime() >= f);
    }
    if (to) {
      const t = new Date(to).getTime();
      if (!isNaN(t))
        filtered = filtered.filter((b) => new Date(b.startAt).getTime() < t);
    }
    const p = parsePositiveInt(page, DEFAULT_PAGE);
    const ps = Math.min(
      parsePositiveInt(pageSize, DEFAULT_PAGE_SIZE),
      MAX_PAGE_SIZE,
    );
    const start = (p - 1) * ps;
    const items = filtered.slice(start, start + ps);
    res.json({ items, total: filtered.length });
  });
  router.get("/owner/bookings/:bookingId", auth, (req, res) => {
    const b = bookings.find((x) => x.id === req.params.bookingId);
    if (!b)
      return res
        .status(404)
        .json({ code: "NotFound", message: "Booking not found" });
    res.json(b);
  });
  router.delete("/owner/bookings/:bookingId", auth, (req, res) => {
    try {
      const b = cancelBooking(req.params.bookingId);
      res.json(b);
    } catch (e) {
      res.status(404).json({ code: "NotFound", message: (e as Error).message });
    }
  });

  // Health: формализован в TypeSpec (HealthStatus), доступен как /health и /api/health
  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Mount router at both / and /api for Vite proxy compatibility
  app.use("/api", router);
  app.use(router);

  // Serve frontend static from dist/ when present (production Docker)
  const distCandidates = [
    path.resolve("dist"),
    path.resolve(process.cwd(), "dist"),
  ];
  // file-relative fallback for compiled output (dist/server/server/app.js -> ../../)
  try {
    const fileDir = path.dirname(new URL(import.meta.url).pathname);
    // Windows: /S:/... -> S:/...
    const normalized = fileDir.replace(/^\/([A-Z]:)/, "$1");
    distCandidates.push(path.resolve(normalized, "../../dist"));
    distCandidates.push(path.resolve(normalized, "../../../dist"));
  } catch {
    // ignore
  }
  const distPath = distCandidates.find(
    (p) => fs.existsSync(p) && fs.existsSync(path.join(p, "index.html")),
  );
  if (distPath) {
    app.use(express.static(distPath));
    app.get("/*splat", (req, res, next) => {
      if (req.path.startsWith("/api") || req.path === "/health") return next();
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  return app;
}
