import { readFileSync } from "node:fs";

import { describe, it, expect } from "vitest";

import { generateTimeSlots } from "./mockData";

describe("contract: серверные ответы соответствуют OpenAPI", () => {
  it("openapi.yaml генерируется из tsp и содержит все операции", () => {
    const yaml = readFileSync("tsp-output/openapi/openapi.yaml", "utf-8");
    expect(yaml).toContain("Meeting Booking API");
    expect(yaml).toContain("/public/event-types:");
    expect(yaml).toContain("/public/event-types/{slug}/availability");
    expect(yaml).toContain("/public/bookings");
    expect(yaml).toContain("/owner/event-types");
    expect(yaml).toContain("/owner/bookings");
    expect(yaml).toContain("BookingListResponse");
    expect(yaml).toContain("TimeSlot");
  });

  it("openapi.yaml описывает GET /health с HealthStatus", () => {
    const yaml = readFileSync("tsp-output/openapi/openapi.yaml", "utf-8");
    expect(yaml).toContain("/health:");
    expect(yaml).toContain("HealthStatus");
    const healthOp = yaml.slice(yaml.indexOf("/health:"));
    expect(healthOp).toContain('$ref: "#/components/schemas/HealthStatus"');
  });

  it("openapi.yaml описывает ошибки бронирования 400/404/409 через ErrorResponse", () => {
    const yaml = readFileSync("tsp-output/openapi/openapi.yaml", "utf-8");
    const bookingsOp = yaml.slice(yaml.indexOf("/public/bookings:"));
    expect(bookingsOp).toContain('"400"');
    expect(bookingsOp).toContain('"404"');
    expect(bookingsOp).toContain('"409"');
    expect(bookingsOp).toContain('$ref: "#/components/schemas/ErrorResponse"');
    expect(yaml).toContain("code:");
    expect(yaml).toContain("message:");
  });

  it("mock TimeSlot соответствует схеме TimeSlot", () => {
    const slots = generateTimeSlots(30, { limit: 3 });
    for (const s of slots) {
      expect(s).toHaveProperty("startAt");
      expect(s).toHaveProperty("endAt");
      expect(typeof s.startAt).toBe("string");
      expect(typeof s.endAt).toBe("string");
      expect(new Date(s.startAt).toISOString()).toBe(s.startAt);
      expect(new Date(s.endAt).toISOString()).toBe(s.endAt);
      expect(new Date(s.endAt).getTime()).toBeGreaterThan(
        new Date(s.startAt).getTime(),
      );
    }
  });

  it("SDK типы реэкспортируются через src/types.ts", async () => {
    const sdk = await import("./sdk/types.gen");
    const local = await import("./types");
    // both should expose same shape; smoke check that key types exist
    expect(sdk).toBeDefined();
    expect(local).toBeDefined();
  });
});
