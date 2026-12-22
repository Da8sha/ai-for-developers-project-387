#!/usr/bin/env node
// Resolves app_status from the check step's outcome + status output.
// "success" ONLY on outcome=success AND status=success. A correctly
// performed check that found a broken app is "failure" (agent may still
// analyze). Anything else (missing/empty/unknown status, outcome
// failure/cancelled/skipped, contradictions) is "error" — never healthy.

export function resolveAppStatus({ outcome, status } = {}) {
  if (outcome !== "success") return "error";
  if (status === "success") return "success";
  if (status === "failure") return "failure";
  return "error";
}

if (process.argv[1]?.endsWith("app-status.mjs")) {
  const appStatus = resolveAppStatus({
    outcome: process.env.APP_CHECK_OUTCOME ?? "",
    status: process.env.APP_CHECK_STATUS ?? "",
  });
  console.log(`app_status=${appStatus}`);
  if (process.env.GITHUB_OUTPUT) {
    const { appendFile } = await import("node:fs/promises");
    await appendFile(process.env.GITHUB_OUTPUT, `app_status=${appStatus}\n`);
  }
}
