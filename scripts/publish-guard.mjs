#!/usr/bin/env node
// Atomic publish guard: the full allow-listed set is scanned and staged in
// a sibling staging directory FIRST. Only on complete success is the set
// swapped into the publish directory. On ANY error (taint, scanner
// exception, read/copy failure, symlink escape) both staging and publish
// directories are emptied — no partially prepared files remain uploadable.
// Usage: node scripts/publish-guard.mjs <workDir> <publishDir> <file...>

import {
  copyFile,
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
} from "node:fs/promises";
import path from "node:path";

import { scanText } from "./secret-guard.mjs";

async function wipe(dir) {
  await rm(dir, { recursive: true, force: true });
}

export async function publishGuarded({
  workDir,
  publishDir,
  files,
  env = process.env,
  scan = scanText,
}) {
  const stagingDir = `${publishDir}.staging`;
  const published = [];
  const tainted = [];
  try {
    await wipe(stagingDir);
    await mkdir(stagingDir, { recursive: true });
    const workReal = await realpath(workDir).catch(() => path.resolve(workDir));
    for (const f of files) {
      const src = path.join(workDir, f);
      let st;
      try {
        st = await lstat(src);
      } catch {
        continue; // absent file: not part of the set
      }
      if (st.isSymbolicLink()) {
        const target = await realpath(src).catch(() => "");
        if (!target.startsWith(workReal)) {
          return await abort({
            ok: false,
            published: [],
            tainted: [{ file: f, reason: "symlink-escape" }],
            guardError: false,
          });
        }
      }
      if (!st.isFile()) {
        return await abort({
          ok: false,
          published: [],
          tainted,
          guardError: true,
          error: `not a regular file: ${f}`,
        });
      }
      let text;
      try {
        text = await readFile(src, "utf8");
      } catch (err) {
        return await abort({
          ok: false,
          published: [],
          tainted,
          guardError: true,
          error: String(err?.message ?? err),
        });
      }
      let why = null;
      try {
        why = scan(text, env);
      } catch {
        return await abort({
          ok: false,
          published: [],
          tainted,
          guardError: true,
        });
      }
      if (why) tainted.push({ file: f, reason: why });
      if (!why) {
        const dest = path.join(stagingDir, f);
        await mkdir(path.dirname(dest), { recursive: true });
        await copyFile(src, dest);
        published.push(f);
      }
    }
    if (tainted.length) {
      return await abort({
        ok: false,
        published: [],
        tainted,
        guardError: false,
      });
    }
    // Success: swap staging into publish dir atomically-ish (same parent).
    await wipe(publishDir);
    await rename(stagingDir, publishDir);
    return { ok: true, published, tainted: [], guardError: false };
  } catch (err) {
    return await abort({
      ok: false,
      published: [],
      tainted,
      guardError: true,
      error: String(err?.message ?? err),
    });
  }

  async function abort(result) {
    // Remove staged copies AND any previous publish contents: nothing
    // prepared may remain uploadable after a failed publish.
    await wipe(stagingDir).catch(() => {});
    await wipe(publishDir).catch(() => {});
    await mkdir(publishDir, { recursive: true }).catch(() => {});
    return result;
  }
}

if (process.argv[1]?.endsWith("publish-guard.mjs")) {
  const [workDir, publishDir, ...files] = process.argv.slice(2);
  try {
    const result = await publishGuarded({ workDir, publishDir, files });
    for (const t of result.tainted)
      console.log(`tainted (nothing published): ${t.file} (${t.reason})`);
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
