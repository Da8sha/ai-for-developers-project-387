import { describe, expect, it } from "vitest";

import {
  extractDecisionFromStdout,
  validateDecision,
} from "./validate-agent-decision.mjs";

const problem = { code: "app_unreachable", fingerprint: "fp1", httpStatus: 0 };
const report = (problems) => ({
  status: problems.length ? "failure" : "success",
  problems,
});
const healthy = report([]);
const dec = (o) => ({ search_error: false, ...o });

describe("validateDecision", () => {
  it("accepts create_issue, existing_issue and no_action", () => {
    expect(
      validateDecision(
        dec({
          decisions: [
            {
              code: "app_unreachable",
              fingerprint: "fp1",
              decision: "create_issue",
              issue_number: null,
              rationale: "r",
            },
          ],
        }),
        report([problem]),
        [],
      ).ok,
    ).toBe(true);
    expect(
      validateDecision(
        dec({
          decisions: [
            {
              code: "app_unreachable",
              fingerprint: "fp1",
              decision: "existing_issue",
              issue_number: 7,
              rationale: "r",
            },
          ],
        }),
        report([problem]),
        [{ number: 7, fingerprint: "fp1", state: "open" }],
      ).ok,
    ).toBe(true);
    expect(validateDecision(dec({ decisions: [] }), healthy, []).ok).toBe(true);
  });
  it("rejects broken/bad-typed/incomplete decisions", () => {
    expect(validateDecision("{bad", healthy, []).ok).toBe(false);
    expect(
      validateDecision(
        dec({
          decisions: [
            {
              code: "app_unreachable",
              fingerprint: "fp1",
              decision: "close_issue",
              issue_number: null,
              rationale: "",
            },
          ],
        }),
        report([problem]),
        [],
      ).ok,
    ).toBe(false);
    expect(
      validateDecision(dec({ decisions: [] }), report([problem]), []).ok,
    ).toBe(false); // no_action with problem
    expect(validateDecision({ decisions: [] }, healthy, []).ok).toBe(false); // missing search_error
  });
  it("rejects duplicates, mismatches, missing numbers and duplicate-create", () => {
    const d = {
      code: "app_unreachable",
      fingerprint: "fp1",
      decision: "create_issue",
      issue_number: null,
      rationale: "",
    };
    expect(
      validateDecision(dec({ decisions: [d, d] }), report([problem]), []).ok,
    ).toBe(false);
    expect(
      validateDecision(
        dec({ decisions: [{ ...d, fingerprint: "nope" }] }),
        report([problem]),
        [],
      ).ok,
    ).toBe(false);
    expect(
      validateDecision(
        dec({ decisions: [{ ...d, decision: "existing_issue" }] }),
        report([problem]),
        [],
      ).ok,
    ).toBe(false);
    expect(
      validateDecision(dec({ decisions: [d] }), report([problem]), [
        { number: 1, fingerprint: "fp1", state: "open" },
      ]).ok,
    ).toBe(false);
    expect(
      validateDecision(
        dec({
          decisions: [{ ...d, decision: "existing_issue", issue_number: 7 }],
        }),
        report([problem]),
        [{ number: 7, fingerprint: "other", state: "open" }],
      ).ok,
    ).toBe(false);
  });
  it("Major 1: existing_issue via legacy alias is accepted; foreign alias rejected", () => {
    const legacyProblem = {
      code: "local_smoke_failed",
      fingerprint: "fp1",
      legacy_fingerprints: ["localsmokefailed"],
    };
    const rep = report([legacyProblem]);
    const existing = dec({
      decisions: [
        {
          code: "local_smoke_failed",
          fingerprint: "fp1",
          decision: "existing_issue",
          issue_number: 31,
          rationale: "",
        },
      ],
    });
    expect(
      validateDecision(existing, rep, [
        { number: 31, fingerprint: "localsmokefailed", state: "open" },
      ]).ok,
    ).toBe(true);
    // closed legacy issue does not count
    expect(
      validateDecision(existing, rep, [
        { number: 31, fingerprint: "localsmokefailed", state: "closed" },
      ]).ok,
    ).toBe(false);
    // create_issue forbidden when legacy issue exists
    const create = dec({
      decisions: [
        {
          code: "local_smoke_failed",
          fingerprint: "fp1",
          decision: "create_issue",
          issue_number: null,
          rationale: "",
        },
      ],
    });
    expect(
      validateDecision(create, rep, [
        { number: 31, fingerprint: "localsmokefailed", state: "open" },
      ]).ok,
    ).toBe(false);
    // alias belonging to a different problem is foreign here
    const other = report([
      legacyProblem,
      {
        code: "app_unreachable",
        fingerprint: "fp2",
        legacy_fingerprints: ["otheralias"],
      },
    ]);
    const both = dec({
      decisions: [
        {
          code: "local_smoke_failed",
          fingerprint: "fp1",
          decision: "create_issue",
          issue_number: null,
          rationale: "",
        },
        {
          code: "app_unreachable",
          fingerprint: "fp2",
          decision: "existing_issue",
          issue_number: 31,
          rationale: "",
        },
      ],
    });
    expect(
      validateDecision(both, other, [
        { number: 31, fingerprint: "localsmokefailed", state: "open" },
      ]).ok,
    ).toBe(false);
  });
  it("handles search_error and multi-problem coverage", () => {
    expect(
      validateDecision(
        { search_error: true, decisions: [] },
        report([problem]),
        [],
      ).ok,
    ).toBe(true);
    expect(
      validateDecision(
        {
          search_error: true,
          decisions: [
            {
              code: "app_unreachable",
              fingerprint: "fp1",
              decision: "create_issue",
              issue_number: null,
              rationale: "",
            },
          ],
        },
        report([problem]),
        [],
      ).ok,
    ).toBe(false);
    const p2 = {
      code: "health_unhealthy",
      fingerprint: "fp2",
      httpStatus: 500,
    };
    const one = [
      {
        code: "app_unreachable",
        fingerprint: "fp1",
        decision: "create_issue",
        issue_number: null,
        rationale: "",
      },
    ];
    expect(
      validateDecision(dec({ decisions: one }), report([problem, p2]), []).ok,
    ).toBe(false);
  });
});

describe("extractDecisionFromStdout (T0 method)", () => {
  const block = `<!-- monitoring-decision -->{"decisions":[],"search_error":false}<!-- /monitoring-decision -->`;
  it("extracts from --format json text events and plain text", () => {
    const jsonl = `${JSON.stringify({ type: "text", part: { text: block } })}\n`;
    expect(extractDecisionFromStdout(jsonl)).toEqual({
      decisions: [],
      search_error: false,
    });
    expect(extractDecisionFromStdout(block).decisions).toEqual([]);
  });
  it("rejects zero or two blocks and broken JSON", () => {
    expect(() => extractDecisionFromStdout("no marker")).toThrow();
    expect(() => extractDecisionFromStdout(`${block}\n${block}`)).toThrow();
    expect(() =>
      extractDecisionFromStdout(
        "<!-- monitoring-decision -->{bad<!-- /monitoring-decision -->",
      ),
    ).toThrow();
  });
});
