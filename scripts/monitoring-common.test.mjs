import { describe, expect, it } from "vitest";

import {
  demoFingerprintFor,
  fingerprintFor,
  maskSecret,
} from "./monitoring-common.mjs";

describe("monitoring-common (T1)", () => {
  it("masks APP_URL value and host in text", () => {
    const secret = "https://example.invalid";
    const out = maskSecret(
      `failed ${secret}/health host example.invalid`,
      secret,
    );
    expect(out).not.toContain("example.invalid");
    expect(out).toContain("<APP_URL>");
  });
  it("masks userinfo and password from URL", () => {
    const secret = "https://user:p4ss@example.invalid:8443/app";
    const out = maskSecret(`a ${secret} b user:p4ss@ c p4ss`, secret);
    expect(out).not.toContain("p4ss");
    expect(out).not.toContain("user:p4ss");
    expect(out).not.toContain("example.invalid");
  });
  it("fingerprint is stable and demo space differs", () => {
    expect(fingerprintFor("c", "u", "d")).toBe(fingerprintFor("c", "u", "d"));
    expect(demoFingerprintFor("c", "u", "d")).not.toBe(
      fingerprintFor("c", "u", "d"),
    );
    expect(demoFingerprintFor("c", "u", "d")).toBe(
      demoFingerprintFor("c", "u", "d"),
    );
  });
});
