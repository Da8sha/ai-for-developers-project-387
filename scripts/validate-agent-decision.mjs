#!/usr/bin/env node
// Deterministic validator for agent decisions (spec #40 §4.2). Validates the
// WHOLE decision before any Issue mutation; never fixes/substitutes it.
// CLI: node scripts/validate-agent-decision.mjs <agent-decision.json> <result.json> [known-issues.json]
// known-issues.json: [{number, fingerprint, state:"open"}] (open issues only).
// Exit 0 = valid; exit 1 = invalid (errors listed as JSON on stdout).

import { readFile } from "node:fs/promises";

export const DECISION_TYPES = ["create_issue", "existing_issue"];

export function validateDecision(decision, report, knownIssues) {
  const errors = [];
  if (typeof decision === "string") {
    try {
      decision = JSON.parse(decision);
    } catch {
      return { ok: false, errors: ["decision is not valid JSON"] };
    }
  }
  if (!decision || typeof decision !== "object" || Array.isArray(decision)) {
    return { ok: false, errors: ["decision must be an object"] };
  }
  const problems = report?.problems ?? [];
  const problemFps = problems.map((p) => p.fingerprint).filter(Boolean);
  if (problemFps.length !== problems.length) {
    errors.push("report problem without fingerprint");
  }
  if (!Array.isArray(decision.decisions)) {
    return { ok: false, errors: [...errors, "decisions must be an array"] };
  }
  if (typeof decision.search_error !== "boolean") {
    errors.push("search_error must be a boolean");
  }
  if (decision.search_error === true && decision.decisions.length > 0) {
    errors.push("search_error=true forbids decisions");
  }
  // no_action representation
  if (decision.decisions.length === 0) {
    if (decision.search_error === false && problems.length > 0) {
      errors.push(
        "empty decisions (no_action) not allowed when problems exist",
      );
    }
    return {
      ok: errors.length === 0,
      errors,
      searchError: decision.search_error === true,
    };
  }
  if (decision.search_error === true) return { ok: false, errors };

  const known = new Map();
  const aliasToCurrent = new Map();
  for (const prob of problems) {
    for (const alias of prob.legacy_fingerprints ?? []) {
      if (!aliasToCurrent.has(alias)) aliasToCurrent.set(alias, []);
      aliasToCurrent.get(alias).push(prob.fingerprint);
    }
  }
  const addKnown = (keyFp, number) => {
    if (!known.has(keyFp)) known.set(keyFp, []);
    if (!known.get(keyFp).includes(number)) known.get(keyFp).push(number);
  };
  for (const issue of knownIssues ?? []) {
    if (issue?.state === "open" && issue.fingerprint) {
      addKnown(issue.fingerprint, issue.number);
      for (const current of aliasToCurrent.get(issue.fingerprint) ?? [])
        addKnown(current, issue.number);
    }
  }
  const byFp = new Map(problems.map((p) => [p.fingerprint, p]));
  const seen = new Set();
  for (const d of decision.decisions) {
    const where = `decision[${d?.fingerprint ?? "?"}]`;
    if (!d || typeof d !== "object") {
      errors.push(`${where}: not an object`);
      continue;
    }
    if (typeof d.code !== "string" || !d.code)
      errors.push(`${where}: missing code`);
    if (typeof d.fingerprint !== "string" || !d.fingerprint) {
      errors.push(`${where}: missing fingerprint`);
      continue;
    }
    if (seen.has(d.fingerprint)) errors.push(`${where}: duplicate fingerprint`);
    seen.add(d.fingerprint);
    const problem = byFp.get(d.fingerprint);
    if (!problem) {
      errors.push(`${where}: fingerprint not in report`);
      continue;
    }
    if (d.code !== problem.code)
      errors.push(`${where}: code mismatch with report`);
    if (!DECISION_TYPES.includes(d.decision)) {
      errors.push(
        `${where}: unknown decision type ${JSON.stringify(d.decision)}`,
      );
      continue;
    }
    if (typeof d.rationale !== "string")
      errors.push(`${where}: rationale must be a string`);
    if (d.decision === "create_issue") {
      if (d.issue_number !== null && d.issue_number !== undefined) {
        errors.push(`${where}: create_issue requires issue_number=null`);
      }
      if (knownIssues == null)
        errors.push(`${where}: search facts required for create_issue`);
      else if (known.has(d.fingerprint))
        errors.push(`${where}: create_issue duplicates existing open issue`);
    } else {
      if (!Number.isInteger(d.issue_number) || d.issue_number <= 0) {
        errors.push(
          `${where}: existing_issue requires positive integer issue_number`,
        );
      } else if (knownIssues == null) {
        errors.push(`${where}: search facts required for existing_issue`);
      } else if (!(known.get(d.fingerprint) ?? []).includes(d.issue_number)) {
        errors.push(
          `${where}: existing_issue does not match an open issue with this fingerprint`,
        );
      }
    }
  }
  for (const fp of problemFps) {
    if (!seen.has(fp))
      errors.push(`missing decision for problem fingerprint ${fp}`);
  }
  return {
    ok: errors.length === 0,
    errors,
    searchError: decision.search_error === true,
  };
}

// T0-confirmed extraction: opencode run --format json emits JSONL events;
// final text is in `text` events; exactly one marker block must be present.
export function textFromEvents(events) {
  return events
    .filter((e) => e?.type === "text")
    .map((e) => e.part?.text ?? e.text ?? "")
    .join("");
}

export function extractDecisionFromStdout(stdoutText) {
  const texts = [];
  for (const line of String(stdoutText).split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    try {
      const ev = JSON.parse(trimmed);
      if (ev?.type === "text" && typeof ev.part?.text === "string")
        texts.push(ev.part.text);
      else if (ev?.type === "text" && typeof ev.text === "string")
        texts.push(ev.text);
    } catch {
      /* non-JSON lines ignored; marker check below still applies */
    }
  }
  const joined = texts.length ? texts.join("") : String(stdoutText);
  const re =
    /<!-- monitoring-decision -->([\s\S]*?)<!-- \/monitoring-decision -->/g;
  const blocks = [...joined.matchAll(re)];
  if (blocks.length !== 1)
    throw new Error(
      `expected exactly one monitoring-decision block, found ${blocks.length}`,
    );
  return JSON.parse(blocks[0][1].trim());
}

if (
  import.meta.url === `file://${process.argv[1]}`.replace(/\\/g, "/") ||
  process.argv[1]?.endsWith("validate-agent-decision.mjs")
) {
  const [decisionPath, reportPath, knownPath] = process.argv.slice(2);
  try {
    const raw = await readFile(decisionPath, "utf8");
    let decision;
    try {
      decision = JSON.parse(raw);
    } catch {
      console.log(
        JSON.stringify({ ok: false, errors: ["decision is not valid JSON"] }),
      );
      process.exit(1);
    }
    const report = JSON.parse(await readFile(reportPath, "utf8"));
    const known = knownPath
      ? JSON.parse(await readFile(knownPath, "utf8"))
      : null;
    const result = validateDecision(decision, report, known);
    console.log(JSON.stringify(result));
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.log(
      JSON.stringify({ ok: false, errors: [String(err?.message ?? err)] }),
    );
    process.exit(1);
  }
}
