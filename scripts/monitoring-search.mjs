#!/usr/bin/env node
// Read-only search facts for the agent: paginated open issues reduced to
// anonymized metadata (number/title/url/fingerprint). No bodies are exposed.
// Usage: GH_REPO=owner/repo node scripts/monitoring-search.mjs <out.json>

import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { promisify } from "node:util";

import { listOpenIssues } from "./monitoring-executor.mjs";

const execFileP = promisify(execFile);
const outPath = process.argv[2] ?? "monitoring-output/known-issues.json";
const repo = process.env.GH_REPO ?? "";
try {
  const issues = await listOpenIssues(async (args) => {
    const { stdout } = await execFileP(process.env.GH_BIN ?? "gh", args, {
      env: process.env,
      maxBuffer: 10 * 1024 * 1024,
    });
    return stdout;
  }, repo);
  await writeFile(outPath, `${JSON.stringify(issues, null, 2)}\n`);
} catch (err) {
  await writeFile(
    outPath,
    `${JSON.stringify({ search_error: true, error: String(err?.message ?? err) }, null, 2)}\n`,
  ).catch(() => {});
  console.error(`search failed: ${err?.message ?? err}`);
  process.exit(1);
}
