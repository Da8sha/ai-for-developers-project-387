#!/usr/bin/env node
// Verifies trusted search journal against report + agent decision (D2/D3).
// Usage: MONITORING_JOURNAL_KEY=... node scripts/verify-search-journal.mjs
//   <journal.jsonl> <result.json> <agent-decision.json> <agent-exit.txt> [raw.jsonl]
// Exit 0 = search evidence valid; exit 1 = invalid (details as JSON, no secrets).
// Healthy report (no problems): journal must be empty, decision must be no_action.

import { readFile } from "node:fs/promises";

import { verifyJournalChain } from "./monitoring-search-core.mjs";

export function verifySearchEvidence({
  journal,
  report,
  decision,
  agentExit,
  agentOutcome = "",
  key,
  rawText = "",
}) {
  const errors = [];
  const problems = report?.problems ?? [];
  const problemFps = problems.map((p) => p.fingerprint);
  const chain = verifyJournalChain(journal, key);
  if (!chain.ok) errors.push(`journal: ${chain.error}`);
  const okEntries = journal.filter((e) => e.result === "ok");
  const errEntries = journal.filter((e) => e.result !== "ok");
  if (errEntries.length) errors.push("search_error recorded in journal");
  const journaledFps = okEntries.map((e) => e.fingerprint);
  for (const fp of problemFps) {
    if (!journaledFps.includes(fp))
      errors.push(`missing search for problem ${fp}`);
  }
  for (const fp of journaledFps) {
    if (!problemFps.includes(fp))
      errors.push(`foreign fingerprint in journal ${fp}`);
  }
  // Tool-use corroboration: raw JSONL (when provided) must show codemode calls.
  if (rawText) {
    const calls = [
      ...rawText.matchAll(/tools\.monitoring\.search|monitoring_search/g),
    ].length;
    if (problems.length && calls === 0)
      errors.push("no tool_use evidence in raw agent output");
  }
  if (
    typeof agentExit !== "number" ||
    Number.isNaN(agentExit) ||
    agentExit !== 0
  ) {
    errors.push(`agent exit code invalid/nonzero: ${String(agentExit)}`);
  }
  if (problems.length > 0 && agentOutcome !== "success") {
    errors.push(
      `agent step outcome not success: ${JSON.stringify(agentOutcome)}`,
    );
  }
  if (
    decision?.search_error === true &&
    problems.length > 0 &&
    errEntries.length === 0 &&
    okEntries.length > 0
  ) {
    errors.push("search_error=true contradicts successful journal searches");
  }
  // Decision must match factual search results.
  if (problems.length === 0) {
    if (
      (decision?.decisions ?? []).length !== 0 ||
      decision?.search_error !== false
    ) {
      errors.push("healthy report requires no_action decision");
    }
  } else if (!errEntries.length) {
    const byFp = new Map(
      okEntries.map((e) => [e.fingerprint, e.issueNumbers ?? []]),
    );
    // ambiguity: multiple open issues for one fingerprint
    for (const [fp, nums] of byFp) {
      if (nums.length > 1) {
        const d = (decision?.decisions ?? []).find((x) => x.fingerprint === fp);
        if (d?.decision === "create_issue")
          errors.push(`ambiguous search result for ${fp}: create forbidden`);
      }
    }
    for (const d of decision?.decisions ?? []) {
      const found = byFp.get(d.fingerprint);
      if (found === undefined) continue; // missing-search already reported
      if (d.decision === "create_issue" && found.length > 0) {
        errors.push(
          `create_issue contradicts search result for ${d.fingerprint}`,
        );
      }
      if (d.decision === "existing_issue" && !found.includes(d.issue_number)) {
        errors.push(
          `existing_issue #${d.issue_number} not found by search for ${d.fingerprint}`,
        );
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

if (process.argv[1]?.endsWith("verify-search-journal.mjs")) {
  const [journalPath, reportPath, decisionPath, exitPath, rawPath] =
    process.argv.slice(2);
  try {
    const parseLines = (t) =>
      t
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l));
    const journalText = await readFile(journalPath, "utf8").catch(() => "");
    const journal = journalText.trim() ? parseLines(journalText) : [];
    const report = JSON.parse(await readFile(reportPath, "utf8"));
    const decision = JSON.parse(await readFile(decisionPath, "utf8"));
    const exitRaw = await readFile(exitPath, "utf8").catch(() => "");
    const agentExit =
      exitRaw.trim() === "" ? Number.NaN : Number(exitRaw.trim());
    const rawText = rawPath
      ? await readFile(rawPath, "utf8").catch(() => "")
      : "";
    const result = verifySearchEvidence({
      journal,
      report,
      decision,
      agentExit,
      key: process.env.MONITORING_JOURNAL_KEY ?? "",
      agentOutcome: process.env.AGENT_OUTCOME ?? "",
      rawText,
    });
    console.log(JSON.stringify(result));
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.log(
      JSON.stringify({ ok: false, errors: [String(err?.message ?? err)] }),
    );
    process.exit(1);
  }
}
