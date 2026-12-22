#!/usr/bin/env node
// Testable secret guard (D4). Scans files for: full APP_URL value, its
// origin, its hostname, URL userinfo password, values of known secret env
// vars, and common token shapes. Reports only filenames (never the matched
// secret). Usage: APP_URL=... node scripts/secret-guard.mjs <file...>
// Exit 1 if any file is tainted.

import { readFile } from "node:fs/promises";

export function secretNeedles(env = process.env) {
  const needles = new Set();
  const url = env.APP_URL ?? "";
  if (url) {
    needles.add(url);
    try {
      const u = new URL(url);
      needles.add(u.origin);
      needles.add(u.hostname);
      if (u.username) needles.add(u.username);
      if (u.password) needles.add(decodeURIComponent(u.password));
      const noSlash = url.replace(/\/$/, "");
      needles.add(noSlash);
    } catch {
      /* literal value above still scanned */
    }
  }
  for (const name of [
    "GITHUB_TOKEN",
    "GH_TOKEN",
    "OPENCODE_API_KEY",
    "AGENT_GITHUB_TOKEN",
  ]) {
    const v = env[name];
    if (v && v.length >= 8) needles.add(v);
  }
  return [...needles].filter(Boolean);
}

const TOKEN_PATTERNS = [
  /ghp_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /gho_[A-Za-z0-9]{20,}/,
  /ghs_[A-Za-z0-9]{20,}/,
  /ghu_[A-Za-z0-9]{20,}/,
  /ghr_[A-Za-z0-9]{20,}/,
  /sk-[A-Za-z0-9_-]{16,}/,
  /Authorization:\s*Bearer\s+\S+/i,
  /[?&](token|access_token|password|passwd)=[^&\s]+/i,
];

export function scanText(text, env = process.env) {
  for (const n of secretNeedles(env)) {
    if (n && text.includes(n)) return "secret-value";
  }
  for (const re of TOKEN_PATTERNS) {
    if (re.test(text)) return "token-pattern";
  }
  return null;
}

export async function scanFiles(files, env = process.env) {
  const tainted = [];
  for (const f of files) {
    try {
      const text = await readFile(f, "utf8");
      const why = scanText(text, env);
      if (why) tainted.push({ file: f, reason: why });
    } catch {
      /* missing file: nothing to publish anyway */
    }
  }
  return tainted;
}

// Service markers must not be forgeable from user/agent free text.
export function stripMarkerSpoofing(text) {
  return String(text ?? "").replace(
    /<!--\s*\/?\s*monitoring-(fingerprint|search|decision|demo)[^>]*-->/g,
    "[stripped]",
  );
}

if (process.argv[1]?.endsWith("secret-guard.mjs")) {
  const tainted = await scanFiles(process.argv.slice(2));
  for (const t of tainted) console.log(`tainted: ${t.file} (${t.reason})`);
  process.exit(tainted.length ? 1 : 0);
}
