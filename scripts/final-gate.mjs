#!/usr/bin/env node
// Final gate (D5 test 16/17): success only when ALL THREE independent
// statuses are exactly "success". Missing/cancelled/timed-out statuses fail.

export function gatePassed({ appStatus, agentStatus, executeStatus } = {}) {
  return (
    appStatus === "success" &&
    agentStatus === "success" &&
    executeStatus === "success"
  );
}

if (process.argv[1]?.endsWith("final-gate.mjs")) {
  const ok = gatePassed({
    appStatus: process.env.APP_STATUS ?? "",
    agentStatus: process.env.AGENT_STATUS ?? "",
    executeStatus: process.env.EXECUTE_STATUS ?? "",
  });
  console.log(
    `app_status=${process.env.APP_STATUS || "unknown"} agent_status=${process.env.AGENT_STATUS || "unknown"} execute_status=${process.env.EXECUTE_STATUS || "unknown"}`,
  );
  console.log(ok ? "Monitoring gate passed" : "Monitoring gate failed");
  process.exit(ok ? 0 : 1);
}
