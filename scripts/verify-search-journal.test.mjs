import { spawnSync } from "node:child_process";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { journalEntry } from "./monitoring-search-core.mjs";
import { verifySearchEvidence } from "./verify-search-journal.mjs";

const KEY = "test-key";
const FP = "1111222233334444";
const FP2 = "5555666677778888";
const report = { problems: [{ code: "app_unreachable", fingerprint: FP }] };
const report2 = {
  problems: [
    { code: "app_unreachable", fingerprint: FP },
    { code: "health_unhealthy", fingerprint: FP2 },
  ],
};
const ok = (seq, prev, fp, nums = []) =>
  journalEntry(seq, prev, KEY, {
    fingerprint: fp,
    result: "ok",
    issueNumbers: nums,
  });
const dec = (o) => ({ search_error: false, decisions: [], ...o });
const create = {
  code: "app_unreachable",
  fingerprint: FP,
  decision: "create_issue",
  issue_number: null,
  rationale: "",
};
const rawWithCall = `{"type":"tool_use","part":{"tool":"execute","state":{"input":{"code":"return await tools.monitoring.search({fingerprint:\\"${FP}\\"})"}}}}`;

function base(over = {}) {
  const e1 = ok(1, "GENESIS", FP);
  return {
    journal: [e1],
    report,
    decision: dec({ decisions: [create] }),
    agentExit: 0,
    agentOutcome: "success",
    key: KEY,
    rawText: rawWithCall,
    ...over,
  };
}

describe("verifySearchEvidence (tests 8-12, 17-18)", () => {
  it("accepts matching journal + decision", () => {
    expect(verifySearchEvidence(base()).ok).toBe(true);
  });
  it("8. blocks decision when no factual tool call (empty journal)", () => {
    const r = verifySearchEvidence(base({ journal: [], rawText: "" }));
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/missing search/);
  });
  it("9. code string mentioning the tool without journal execution is not proof", () => {
    const r = verifySearchEvidence(base({ journal: [] })); // rawText still mentions the call
    expect(r.ok).toBe(false);
  });
  it("10. requires search for EVERY problem", () => {
    const e1 = ok(1, "GENESIS", FP);
    const r = verifySearchEvidence(
      base({ journal: [e1], report: report2, rawText: rawWithCall }),
    );
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(new RegExp(FP2));
  });
  it("11. journaled search error blocks even if model hid it (search_error=false + create)", () => {
    const e1 = journalEntry(1, "GENESIS", KEY, {
      fingerprint: FP,
      result: "error:search_error: api boom",
    });
    const r = verifySearchEvidence(base({ journal: [e1] }));
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/search_error recorded/);
  });
  it("12. decision contradicting search result is rejected (create despite found, existing wrong number)", () => {
    const e1 = ok(1, "GENESIS", FP, [7]);
    expect(verifySearchEvidence(base({ journal: [e1] })).ok).toBe(false);
    const wrongNum = dec({
      decisions: [{ ...create, decision: "existing_issue", issue_number: 42 }],
    });
    expect(
      verifySearchEvidence(base({ journal: [e1], decision: wrongNum })).ok,
    ).toBe(false);
    const rightNum = dec({
      decisions: [{ ...create, decision: "existing_issue", issue_number: 7 }],
    });
    expect(
      verifySearchEvidence(base({ journal: [e1], decision: rightNum })).ok,
    ).toBe(true);
  });
  it("ambiguous matches (2 issues) forbid create_issue", () => {
    const e1 = ok(1, "GENESIS", FP, [7, 8]);
    const r = verifySearchEvidence(base({ journal: [e1] }));
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/ambiguous/);
  });
  it("healthy report: empty journal + no_action passes; search claims fail", () => {
    const healthy = { problems: [] };
    expect(
      verifySearchEvidence({
        journal: [],
        report: healthy,
        decision: dec({}),
        agentExit: 0,
        key: KEY,
        rawText: "",
      }).ok,
    ).toBe(true);
    expect(
      verifySearchEvidence({
        journal: [],
        report: healthy,
        decision: dec({ decisions: [create] }),
        agentExit: 0,
        key: KEY,
        rawText: "",
      }).ok,
    ).toBe(false);
  });
  it("18. nonzero agent exit rejects even a well-formed decision", () => {
    const r = verifySearchEvidence(base({ agentExit: 1 }));
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/exit code/);
  });
  it("missing/garbage agent exit blocks even with valid JSON and journal (Major 3)", () => {
    for (const bad of [undefined, null, Number.NaN, 2]) {
      const r = verifySearchEvidence(base({ agentExit: bad }));
      expect(r.ok).toBe(false);
    }
  });
  it("non-success agent outcome blocks (timeout/cancelled/failure) despite valid JSON", () => {
    for (const outcome of [
      "failure",
      "cancelled",
      "timed_out",
      "skipped",
      undefined,
      "",
    ]) {
      const r = verifySearchEvidence(base({ agentOutcome: outcome }));
      expect(r.ok).toBe(false);
    }
    expect(verifySearchEvidence(base({ agentOutcome: "success" })).ok).toBe(
      true,
    );
  });
  it("search_error=true with successful journal + problems is a contradiction (Minor 6)", () => {
    const r = verifySearchEvidence(
      base({ decision: { search_error: true, decisions: [] } }),
    );
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/contradicts/);
  });
  it("tampered journal (forged entry without key) is rejected", () => {
    const forged = [
      {
        seq: 1,
        prevHash: "GENESIS",
        fingerprint: FP,
        result: "ok",
        issueNumbers: [],
        mac: "deadbeef",
      },
    ];
    expect(verifySearchEvidence(base({ journal: forged })).ok).toBe(false);
  });
});

describe("verify-search-journal CLI (4.2: real entry point)", () => {
  async function setupCli({ exitContent } = {}) {
    const dir = await mkdtemp(path.join(tmpdir(), "verify-cli-"));
    const e1 = ok(1, "GENESIS", FP);
    await writeFile(path.join(dir, "journal.jsonl"), `${JSON.stringify(e1)}\n`);
    await writeFile(path.join(dir, "result.json"), JSON.stringify(report));
    await writeFile(
      path.join(dir, "decision.json"),
      JSON.stringify(dec({ decisions: [create] })),
    );
    if (exitContent !== undefined) {
      await writeFile(path.join(dir, "agent-exit.txt"), exitContent);
    }
    return dir;
  }
  function runCli(dir) {
    return spawnSync(
      process.execPath,
      [
        "scripts/verify-search-journal.mjs",
        path.join(dir, "journal.jsonl"),
        path.join(dir, "result.json"),
        path.join(dir, "decision.json"),
        path.join(dir, "agent-exit.txt"),
      ],
      {
        env: {
          ...process.env,
          MONITORING_JOURNAL_KEY: KEY,
          AGENT_OUTCOME: "success",
        },
        encoding: "utf8",
      },
    );
  }
  it("valid exit file passes CLI", async () => {
    const dir = await setupCli({ exitContent: "0\n" });
    expect(runCli(dir).status).toBe(0);
  });
  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["garbage", "not-a-number"],
    ["nonzero", "3"],
  ])("exit file %s fails CLI despite valid JSON", async (_label, content) => {
    const dir = await setupCli({ exitContent: content });
    expect(runCli(dir).status).toBe(1);
  });
});
