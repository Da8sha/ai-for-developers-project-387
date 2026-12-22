import { createHmac } from "node:crypto";
import { appendFile } from "node:fs/promises";

import { listOpenIssues } from "./monitoring-executor.mjs";

export const FINGERPRINT_RE = /^[0-9a-f]{16}$/;

export function assertFingerprint(fp, allowed) {
  if (typeof fp !== "string" || !FINGERPRINT_RE.test(fp)) {
    throw new Error(
      `validation_error: malformed fingerprint ${JSON.stringify(fp)}`,
    );
  }
  if (allowed && !allowed.has(fp)) {
    throw new Error("validation_error: fingerprint not in current report");
  }
  return fp;
}

// Trusted search used by the plugin tool. Repo comes from trusted config
// (caller), never from model arguments. Returns only anonymized metadata:
// number + url + fingerprint (no titles, no bodies).
export async function searchByFingerprint(fp, { repo, runner, allowed } = {}) {
  assertFingerprint(fp, allowed);
  let issues;
  try {
    issues = await listOpenIssues(runner, repo);
  } catch (err) {
    throw new Error(`search_error: ${err?.message ?? err}`);
  }
  const matches = issues
    .filter((i) => i.fingerprint === fp)
    .map((i) => ({ number: i.number, url: i.url, fingerprint: i.fingerprint }));
  return { fingerprint: fp, matches };
}

function hmac(key, data) {
  return createHmac("sha256", key).update(data).digest("hex").slice(0, 32);
}

// Append-only, hash-chained, HMAC-signed journal. Entries are written ONLY by
// the trusted tool executor (host code), never by the model. The HMAC key is
// a per-run value known to the workflow/tool process, not to the agent.
export function journalEntry(seq, prevHash, key, body) {
  const payload = `${seq}|${prevHash}|${body.fingerprint}|${body.result === "ok" ? (body.issueNumbers ?? []).join(",") : body.result}`;
  return { seq, prevHash, ...body, mac: hmac(key, payload) };
}

export async function appendJournal(path, key, entry) {
  await appendFile(path, `${JSON.stringify(entry)}\n`);
}

export function verifyJournalChain(entries, key) {
  let prev = "GENESIS";
  for (const [idx, e] of entries.entries()) {
    if (e.seq !== idx + 1) return { ok: false, error: `seq gap at ${idx}` };
    if (e.prevHash !== prev)
      return { ok: false, error: `chain break at seq ${e.seq}` };
    const expect = journalEntry(e.seq, e.prevHash, key, e);
    if (expect.mac !== e.mac)
      return { ok: false, error: `bad mac at seq ${e.seq}` };
    prev = e.mac;
  }
  return { ok: true };
}
