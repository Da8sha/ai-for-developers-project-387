#!/usr/bin/env node
// External availability check for the deployed application (APP_URL secret).
// Writes monitoring-output/report.md and result.json; never prints APP_URL to
// stdout (secret masking) and always exits 0 when a report was produced —
// the workflow gate step decides the job result from result.json outputs.
// Usage: node scripts/monitoring-check.mjs   (env: APP_URL, optional GITHUB_OUTPUT)

import { createHash } from "node:crypto";
import { mkdir, writeFile, appendFile } from "node:fs/promises";

// Free-tier Render services sleep when idle: the first request pays a cold
// start (~10-15s). One attempt is not enough — allow 30s per probe and retry
// unreachable URLs once before reporting app_unreachable.
const TIMEOUT_MS = 30_000;
const MAX_ATTEMPTS = 2;
const OUT_DIR = "monitoring-output";
const checkedAt = new Date().toISOString();
const rawUrl = process.env.APP_URL ?? "";

function fingerprint(problemCode, normalizedUrl, detail) {
  return createHash("sha256")
    .update(`${problemCode}|${normalizedUrl}|${detail}`)
    .digest("hex")
    .slice(0, 16);
}

function normalize(url) {
  const u = new URL(url);
  u.search = "";
  u.hash = "";
  return u.toString().replace(/\/$/, "") || u.origin;
}

async function probe(url) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
    });
    const body = await res.text().catch(() => "");
    return {
      url,
      ok: res.ok,
      status: res.status,
      durationMs: Date.now() - started,
      error: res.ok
        ? ""
        : `HTTP ${res.status} ${res.statusText}${body ? `: ${body.slice(0, 200)}` : ""}`,
    };
  } catch (err) {
    const kind =
      err?.name === "AbortError"
        ? "timeout"
        : (err?.cause?.code ?? err?.code ?? err?.name ?? "fetch_error");
    return {
      url,
      ok: false,
      status: 0,
      durationMs: Date.now() - started,
      error: `${kind}: ${err?.cause?.message ?? err?.message ?? String(err)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

let problems = [];
let checks = [];
let displayUrl = rawUrl ? "<APP_URL>" : "";

if (!rawUrl.trim()) {
  problems.push({
    code: "missing_app_url",
    detail: "APP_URL is not set",
    httpStatus: 0,
  });
} else {
  let base;
  try {
    base = normalize(rawUrl);
    displayUrl = base;
  } catch {
    problems.push({
      code: "missing_app_url",
      detail: "APP_URL is not a valid URL",
      httpStatus: 0,
    });
  }
  if (base) {
    // Retry only unreachable probes (status 0: timeout/network, e.g. a cold
    // start on the free tier); an HTTP response (404/5xx) is a real answer
    // and is not retried, so the fingerprint stays stable.
    async function probeWithRetry(url) {
      let last = await probe(url);
      for (
        let attempt = 2;
        attempt <= MAX_ATTEMPTS && last.status === 0;
        attempt++
      ) {
        last = await probe(url);
      }
      return last;
    }
    checks = [
      await probeWithRetry(`${base}/`),
      await probeWithRetry(`${base}/health`),
    ];
    for (const c of checks) {
      if (!c.ok) {
        const isHealth = c.url.endsWith("/health");
        problems.push({
          code:
            c.status === 0
              ? "app_unreachable"
              : isHealth
                ? "health_unhealthy"
                : `http_${c.status}`,
          detail: c.error,
          httpStatus: c.status,
          url: c.url,
          durationMs: c.durationMs,
        });
      }
    }
  }
}

const failed = problems.length > 0;
const primary = problems[0] ?? null;
const result = {
  status: failed ? "failure" : "success",
  problem_code: primary?.code ?? "",
  http_status: primary?.httpStatus ?? 0,
  error: primary?.detail ?? "",
  app_url: displayUrl,
  checked_at: checkedAt,
  fingerprint: failed
    ? fingerprint(
        primary.code,
        primary.url ? normalize(primary.url) : displayUrl || "<unset>",
        primary.httpStatus
          ? String(primary.httpStatus)
          : primary.detail.split(":")[0],
      )
    : "",
  checks,
  problems,
};

const lines = [
  "# Monitoring report",
  "",
  `- Status: **${result.status}**`,
  `- Checked at (UTC): ${checkedAt}`,
  `- Application: ${displayUrl || "(APP_URL not set)"}`,
];
if (failed) {
  lines.push(
    "",
    "## Problem",
    "",
    `- Code: \`${result.problem_code}\``,
    `- HTTP status: ${result.http_status || "n/a"}`,
    `- Error: ${result.error}`,
    `- Fingerprint: \`${result.fingerprint}\``,
  );
  if (problems.length > 1) {
    lines.push(
      "",
      "## All problems",
      "",
      ...problems.map((p) => `- \`${p.code}\` ${p.url ?? ""} — ${p.detail}`),
    );
  }
}
lines.push("", "## Checks", "");
if (checks.length === 0) lines.push("- (no checks performed)");
for (const c of checks) {
  lines.push(
    `- \`${c.url}\` → ${c.status || "no response"} (${c.durationMs} ms)${c.error ? ` — ${c.error}` : ""}`,
  );
}
if (!failed) lines.push("", "All checks passed.");
const report = `${lines.join("\n")}\n`;

await mkdir(OUT_DIR, { recursive: true });
await writeFile(
  `${OUT_DIR}/result.json`,
  `${JSON.stringify(result, null, 2)}\n`,
);
await writeFile(`${OUT_DIR}/report.md`, report);

const outputs = [
  `status=${result.status}`,
  `problem_code=${result.problem_code}`,
  `http_status=${result.http_status}`,
  `fingerprint=${result.fingerprint}`,
  `problem_error=${result.error.replace(/\n/g, " ")}`,
];
if (process.env.GITHUB_OUTPUT) {
  await appendFile(process.env.GITHUB_OUTPUT, `${outputs.join("\n")}\n`);
}
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY, report);
}
console.log(
  `[monitoring] status=${result.status} problem=${result.problem_code || "-"} checks=${checks.length}`,
);
