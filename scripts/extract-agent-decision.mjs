#!/usr/bin/env node
// Extract agent-decision.json from raw `opencode run --format json` stdout
// (T0-confirmed method). Secret-guard first: if APP_URL value is present the
// raw output is NOT published and extraction fails. Raw stdout is deleted by
// the workflow after this step; only the sanitized decision is persisted.
// Usage: APP_URL=... node scripts/extract-agent-decision.mjs <raw-stdout> <out.json>

import { readFile, writeFile } from "node:fs/promises";

import { extractDecisionFromStdout } from "./validate-agent-decision.mjs";

const [rawPath, outPath] = process.argv.slice(2);
const raw = await readFile(rawPath, "utf8");
const secret = process.env.APP_URL ?? "";
if (secret && raw.includes(secret)) {
  console.error(
    "secret-guard: APP_URL present in raw agent stdout; refusing to publish",
  );
  process.exit(2);
}
try {
  const decision = extractDecisionFromStdout(raw);
  await writeFile(outPath, `${JSON.stringify(decision, null, 2)}\n`);
} catch (err) {
  console.error(`extraction failed: ${err?.message ?? err}`);
  process.exit(1);
}
