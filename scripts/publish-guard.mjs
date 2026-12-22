#!/usr/bin/env node
// Blocker fix: publish ONLY files that pass secret-guard, into a SEPARATE
// publish directory. Work files stay in the work directory and are never
// uploaded directly. On guard error nothing is published.
// Usage: node scripts/publish-guard.mjs <workDir> <publishDir> <file...>
// (filenames only; parent dirs of nested files are preserved)

import { copyFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

import { scanText } from "./secret-guard.mjs";

export async function publishGuarded({
  workDir,
  publishDir,
  files,
  env = process.env,
  scan = scanText,
}) {
  const published = [];
  const tainted = [];
  for (const f of files) {
    const src = path.join(workDir, f);
    let text;
    try {
      text = await readFile(src, "utf8");
    } catch {
      continue; // absent file: nothing to publish
    }
    let why = null;
    try {
      why = scan(text, env);
    } catch {
      return { ok: false, published: [], tainted, guardError: true };
    }
    if (why) {
      tainted.push({ file: f, reason: why });
      continue;
    }
    const dest = path.join(publishDir, f);
    await mkdir(path.dirname(dest), { recursive: true });
    await copyFile(src, dest);
    published.push(f);
  }
  return { ok: tainted.length === 0, published, tainted, guardError: false };
}

if (process.argv[1]?.endsWith("publish-guard.mjs")) {
  const [workDir, publishDir, ...files] = process.argv.slice(2);
  try {
    const result = await publishGuarded({ workDir, publishDir, files });
    for (const t of result.tainted)
      console.log(`tainted (not published): ${t.file} (${t.reason})`);
    console.log(
      JSON.stringify({
        published: result.published.length,
        tainted: result.tainted.length,
        guardError: result.guardError,
      }),
    );
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.log(
      JSON.stringify({
        ok: false,
        guardError: true,
        error: String(err?.message ?? err),
      }),
    );
    process.exit(1);
  }
}
