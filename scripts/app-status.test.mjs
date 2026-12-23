import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

import { resolveAppStatus } from "./app-status.mjs";

describe("resolveAppStatus (Major 2)", () => {
  it("success only on outcome=success AND status=success", () => {
    expect(resolveAppStatus({ outcome: "success", status: "success" })).toBe(
      "success",
    );
  });
  it("correctly performed check with broken app is failure (agent may analyze)", () => {
    expect(resolveAppStatus({ outcome: "success", status: "failure" })).toBe(
      "failure",
    );
  });
  it.each(["", undefined, null])(
    "missing/empty status => error (%s)",
    (status) => {
      expect(resolveAppStatus({ outcome: "success", status })).toBe("error");
    },
  );
  it("unknown status => error", () => {
    expect(resolveAppStatus({ outcome: "success", status: "unknown" })).toBe(
      "error",
    );
    expect(resolveAppStatus({ outcome: "success", status: "timed_out" })).toBe(
      "error",
    );
  });
  it.each(["failure", "cancelled", "skipped", "timed_out", "", undefined])(
    "outcome %s => error even if status claims success",
    (outcome) => {
      expect(resolveAppStatus({ outcome, status: "success" })).toBe("error");
      expect(resolveAppStatus({ outcome, status: "failure" })).toBe("error");
    },
  );
  it("contradictions are error, never success", () => {
    expect(resolveAppStatus({ outcome: "failure", status: "success" })).toBe(
      "error",
    );
    expect(resolveAppStatus({})).toBe("error");
    expect(resolveAppStatus()).toBe("error");
  });
  it("CLI prints resolved status", () => {
    const run = spawnSync(process.execPath, ["scripts/app-status.mjs"], {
      env: {
        ...process.env,
        APP_CHECK_OUTCOME: "success",
        APP_CHECK_STATUS: "failure",
      },
      encoding: "utf8",
    });
    expect(run.stdout).toContain("app_status=failure");
  });
});
