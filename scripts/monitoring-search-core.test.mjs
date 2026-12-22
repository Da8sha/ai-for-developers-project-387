import { describe, expect, it, vi } from "vitest";

import {
  journalEntry,
  searchByFingerprint,
  verifyJournalChain,
} from "./monitoring-search-core.mjs";

const FP = "1111222233334444";
const FP2 = "5555666677778888";
const allowed = new Set([FP, FP2]);

function runnerWith(issues) {
  return vi.fn(async () => JSON.stringify(issues));
}
const issue = (n, fp) => ({
  number: n,
  title: `secret title ${n}`,
  html_url: `https://example.invalid/issues/${n}`,
  body: `BODY-SHOULD-NOT-LEAK ${n} <!-- monitoring-fingerprint:${fp} -->`,
});

describe("searchByFingerprint (tests 1-7)", () => {
  it("1. returns a match with only anonymized metadata (5. body/title excluded)", async () => {
    const r = await searchByFingerprint(FP, {
      repo: "o/r",
      runner: runnerWith([issue(7, FP)]),
      allowed,
    });
    expect(r.matches).toEqual([
      { number: 7, url: "https://example.invalid/issues/7", fingerprint: FP },
    ]);
    expect(JSON.stringify(r)).not.toContain("BODY-SHOULD-NOT-LEAK");
    expect(JSON.stringify(r)).not.toContain("secret title");
  });
  it("2. returns empty result when nothing matches", async () => {
    const r = await searchByFingerprint(FP, {
      repo: "o/r",
      runner: runnerWith([issue(1, FP2)]),
      allowed,
    });
    expect(r.matches).toEqual([]);
  });
  it("3. throws search_error on API failure (not empty result)", async () => {
    const runner = vi.fn(async () => {
      throw new Error("api boom");
    });
    await expect(
      searchByFingerprint(FP, { repo: "o/r", runner, allowed }),
    ).rejects.toThrow(/search_error/);
  });
  it("4. paginates over more than 100 issues", async () => {
    const all = Array.from({ length: 150 }, (_, i) =>
      issue(i + 1, i === 149 ? FP : FP2),
    );
    let page = 0;
    const runner = vi.fn(async (args) => {
      const url = args[1];
      const slice = url.endsWith("page=1") ? all.slice(0, 100) : all.slice(100);
      page++;
      return JSON.stringify(slice);
    });
    const r = await searchByFingerprint(FP, { repo: "o/r", runner, allowed });
    expect(page).toBe(2);
    expect(r.matches.map((m) => m.number)).toEqual([150]);
  });
  it("6. rejects malformed fingerprint", async () => {
    await expect(
      searchByFingerprint("BAD!!", {
        repo: "o/r",
        runner: runnerWith([]),
        allowed,
      }),
    ).rejects.toThrow(/validation_error/);
    await expect(
      searchByFingerprint("XYZ", {
        repo: "o/r",
        runner: runnerWith([]),
        allowed,
      }),
    ).rejects.toThrow(/validation_error/);
  });
  it("7. rejects well-formed but foreign fingerprint", async () => {
    await expect(
      searchByFingerprint("9999aaaabbbbcccc", {
        repo: "o/r",
        runner: runnerWith([]),
        allowed,
      }),
    ).rejects.toThrow(/not in current report/);
  });
});

describe("journal chain", () => {
  it("signs and verifies sequence; tampering breaks the chain", () => {
    const e1 = journalEntry(1, "GENESIS", "k", {
      fingerprint: FP,
      result: "ok",
      issueNumbers: [7],
    });
    const e2 = journalEntry(2, e1.mac, "k", {
      fingerprint: FP2,
      result: "ok",
      issueNumbers: [],
    });
    expect(verifyJournalChain([e1, e2], "k").ok).toBe(true);
    expect(
      verifyJournalChain([{ ...e1, issueNumbers: [999] }, e2], "k").ok,
    ).toBe(false);
    expect(verifyJournalChain([e1, e2], "wrong-key").ok).toBe(false);
  });
});
