import { createHash } from "node:crypto";

export function sha16(input) {
  return createHash("sha256").update(input).digest("hex").slice(0, 16);
}

// Existing (pre-T1) fingerprint formula, preserved for non-demo problems.
export function fingerprintFor(code, normalizedUrl, detailKey) {
  return sha16(`${code}|${normalizedUrl}|${detailKey}`);
}

export function demoFingerprintFor(code, normalizedUrl, detailKey) {
  return sha16(`monitoring-demo:v1|${code}|${normalizedUrl}|${detailKey}`);
}

export function problemFingerprint(problem, { demo = false } = {}) {
  const urlKey = problem.urlKey ?? "<APP_URL>";
  const detailKey =
    problem.detailKey ??
    (problem.httpStatus ? String(problem.httpStatus) : "<unset>");
  return demo
    ? demoFingerprintFor(problem.code, urlKey, detailKey)
    : fingerprintFor(problem.code, urlKey, detailKey);
}

export function maskSecret(text, secret) {
  if (!text || !secret) return text ?? "";
  let out = String(text).split(secret).join("<APP_URL>");
  try {
    const u = new URL(secret);
    for (const v of [
      u.toString(),
      u.toString().replace(/\/$/, ""),
      u.origin,
      u.host,
      u.hostname,
    ]) {
      if (v) out = out.split(v).join("<APP_URL>");
    }
  } catch {
    /* not a URL: literal replacement above still applies */
  }
  return out;
}

export function fingerprintMarker(fp) {
  return `<!-- monitoring-fingerprint:${fp} -->`;
}
