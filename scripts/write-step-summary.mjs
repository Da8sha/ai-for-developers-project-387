#!/usr/bin/env node
// Writes GITHUB_STEP_SUMMARY exclusively from guard-passed publish copies.
// Falls back to a static safe message on taint, guard error, or missing
// confirmation. Never includes raw report/stderr/exception content unless
// the publish copy passed secret-guard in this step.

import { appendFile, readFile } from "node:fs/promises";
import path from "node:path";

import { scanText } from "./secret-guard.mjs";

export const STATIC_SUMMARY =
  "# Monitoring report\n\nReport was not published to the summary (secret-guard withheld it). See guarded artifacts.\n";

export async function writeStepSummary({
  publishDir,
  summaryPath,
  env = process.env,
  scan = scanText,
}) {
  let body = STATIC_SUMMARY;
  let published = false;
  try {
    const text = await readFile(path.join(publishDir, "report.md"), "utf8");
    if (!scan(text, env)) {
      body = text;
      published = true;
    }
  } catch {
    body = STATIC_SUMMARY;
  }
  if (summaryPath) {
    try {
      await appendFile(summaryPath, body.endsWith("\n") ? body : `${body}\n`);
    } catch {
      return { ok: false, published: false };
    }
  }
  return { ok: true, published };
}

if (process.argv[1]?.endsWith("write-step-summary.mjs")) {
  const [publishDir] = process.argv.slice(2);
  const result = await writeStepSummary({
    publishDir,
    summaryPath: process.env.GITHUB_STEP_SUMMARY ?? "",
  });
  process.exit(result.ok ? 0 : 1);
}
