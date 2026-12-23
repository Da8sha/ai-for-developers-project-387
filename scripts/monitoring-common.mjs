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
    const userinfo = u.username
      ? `${u.username}${u.password ? ":" + u.password : ""}@`
      : "";
    for (const v of [
      u.toString(),
      u.toString().replace(/\/$/, ""),
      u.origin,
      userinfo,
      u.username,
      u.password ? decodeURIComponent(u.password) : "",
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

// Legacy (pre-T1) fingerprint aliases. Old workflow used a single fallback
// marker "localsmokefailed" for ANY local build/smoke failure, and
// missing_app_url used urlKey "<unset>" (unset) or the raw invalid value.
export function legacyAliasesFor(problem, { rawUrl: _rawUrl = "" } = {}) {
  if (
    problem.code === "local_build_failed" ||
    problem.code === "local_smoke_failed"
  ) {
    return ["localsmokefailed"];
  }
  if (problem.code === "missing_app_url") {
    if ((problem.detail ?? "").includes("not set")) {
      return [
        fingerprintFor("missing_app_url", "<unset>", "APP_URL is not set"),
      ];
    }
    return [
      fingerprintFor(
        "missing_app_url",
        "<APP_URL>",
        "APP_URL is not a valid URL",
      ),
    ];
  }
  return [];
}
