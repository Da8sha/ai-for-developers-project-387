import { describe, expect, it } from "vitest";

import { gatePassed } from "./final-gate.mjs";
import { scanText, stripMarkerSpoofing } from "./secret-guard.mjs";

const env = {
  APP_URL: "https://user:p4ss@example.invalid:8443/app?token=abc123",
};

describe("secret-guard (tests 14-15)", () => {
  it("14. detects full URL, origin, hostname and password from APP_URL", () => {
    expect(
      scanText(
        `failed https://user:p4ss@example.invalid:8443/app?token=abc123`,
        env,
      ),
    ).toBeTruthy();
    expect(scanText(`origin https://example.invalid:8443`, env)).toBeTruthy();
    expect(scanText(`dns error example.invalid`, env)).toBeTruthy();
    expect(scanText(`pw p4ss leaked`, env)).toBeTruthy();
    expect(scanText(`clean report <APP_URL> ok`, env)).toBeNull();
  });
  it("15. detects fake tokens in different evidence types", () => {
    const e = { ...env, GITHUB_TOKEN: "gho_faketokenvalue123456" };
    expect(scanText(`journal gho_faketokenvalue123456`, e)).toBeTruthy();
    expect(scanText(`decision ghp_1234567890abcdefghij`, e)).toBeTruthy();
    expect(scanText(`raw github_pat_11ABCDEFG0aBcDeFgHiJkL`, e)).toBeTruthy();
    expect(scanText(`url ?token=supersecretvalue`, e)).toBeTruthy();
    expect(scanText(`ordinary text decisions []`, e)).toBeNull();
  });
  it("detects ghs_/ghu_/ghr_ token shapes (Major 2)", () => {
    expect(scanText(`x ghs_1234567890abcdefghij`, env)).toBeTruthy();
    expect(scanText(`x ghu_1234567890abcdefghij`, env)).toBeTruthy();
    expect(scanText(`x ghr_1234567890abcdefghij`, env)).toBeTruthy();
  });
  it("strips forged monitoring markers from free text", () => {
    const out = stripMarkerSpoofing(
      "x <!-- monitoring-fingerprint:deadbeef --> y <!-- monitoring-search:1 -->",
    );
    expect(out).not.toContain("monitoring-fingerprint:");
    expect(out).not.toContain("monitoring-search:");
    expect(out).toContain("[stripped]");
  });
});

describe("final gate (tests 16-17)", () => {
  it("16. passes only when all three statuses are success", () => {
    expect(
      gatePassed({
        appStatus: "success",
        agentStatus: "success",
        executeStatus: "success",
      }),
    ).toBe(true);
    expect(
      gatePassed({
        appStatus: "failure",
        agentStatus: "success",
        executeStatus: "success",
      }),
    ).toBe(false);
    expect(
      gatePassed({
        appStatus: "success",
        agentStatus: "error",
        executeStatus: "success",
      }),
    ).toBe(false);
    expect(
      gatePassed({
        appStatus: "success",
        agentStatus: "success",
        executeStatus: "error",
      }),
    ).toBe(false);
  });
  it("17. missing/cancelled/timed_out statuses never pass (no false success)", () => {
    for (const v of [
      "",
      undefined,
      null,
      "cancelled",
      "timed_out",
      "skipped",
      "unknown",
    ]) {
      expect(
        gatePassed({
          appStatus: v,
          agentStatus: "success",
          executeStatus: "success",
        }),
      ).toBe(false);
      expect(
        gatePassed({
          appStatus: "success",
          agentStatus: v,
          executeStatus: "success",
        }),
      ).toBe(false);
      expect(
        gatePassed({
          appStatus: "success",
          agentStatus: "success",
          executeStatus: v,
        }),
      ).toBe(false);
    }
    expect(gatePassed({})).toBe(false);
    expect(gatePassed()).toBe(false);
  });
});
