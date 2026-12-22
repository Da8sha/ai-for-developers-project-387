import { describe, expect, it, vi } from "vitest";

import { executeDecisions, listOpenIssues } from "./monitoring-executor.mjs";

const problem = {
  code: "app_unreachable",
  fingerprint: "fp1",
  httpStatus: 0,
  detail: "down",
};
const report = { checked_sha: "abc", checked_at: "now", problems: [problem] };
const createDec = {
  search_error: false,
  decisions: [
    {
      code: "app_unreachable",
      fingerprint: "fp1",
      decision: "create_issue",
      issue_number: null,
      rationale: "r",
    },
  ],
};

function mocks({ issues = [] } = {}) {
  return {
    listIssues: vi.fn(async () => issues),
    createIssue: vi.fn(async () => ({
      number: 42,
      url: "https://example.test/issues/42",
    })),
    commentIssue: vi.fn(async () => {}),
  };
}

describe("executeDecisions", () => {
  it("creates on create_issue and re-checks duplicates before creation", async () => {
    const m = mocks();
    const r = await executeDecisions({ decision: createDec, report, ...m });
    expect(r.ok).toBe(true);
    expect(m.createIssue).toHaveBeenCalledTimes(1);
    expect(m.listIssues.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
  it("comments on valid existing_issue", async () => {
    const m = mocks({
      issues: [{ number: 7, fingerprint: "fp1", state: "open" }],
    });
    const d = {
      search_error: false,
      decisions: [
        {
          code: "app_unreachable",
          fingerprint: "fp1",
          decision: "existing_issue",
          issue_number: 7,
          rationale: "r",
        },
      ],
    };
    const r = await executeDecisions({ decision: d, report, ...m });
    expect(r.ok).toBe(true);
    expect(m.commentIssue).toHaveBeenCalledWith(
      7,
      expect.stringContaining("fp1"),
    );
    expect(m.createIssue).not.toHaveBeenCalled();
  });
  it("performs zero writes on invalid decision, duplicate, search_error, or search failure", async () => {
    const bad = mocks();
    expect(
      (
        await executeDecisions({
          decision: { search_error: false, decisions: [] },
          report,
          ...bad,
        })
      ).ok,
    ).toBe(false);
    expect(bad.createIssue).not.toHaveBeenCalled();

    const dup = mocks({
      issues: [{ number: 1, fingerprint: "fp1", state: "open" }],
    });
    expect(
      (await executeDecisions({ decision: createDec, report, ...dup })).ok,
    ).toBe(false);
    expect(dup.createIssue).not.toHaveBeenCalled();

    const se = mocks();
    const r = await executeDecisions({
      decision: { search_error: true, decisions: [] },
      report,
      ...se,
    });
    expect(r.ok).toBe(true);
    expect(se.createIssue).not.toHaveBeenCalled();

    const boom = mocks();
    boom.listIssues.mockRejectedValue(new Error("api down"));
    await expect(
      executeDecisions({ decision: createDec, report, ...boom }),
    ).rejects.toThrow();
    expect(boom.createIssue).not.toHaveBeenCalled();
  });
  it("13/D5: duplicate appearing between initial and repeated check blocks creation", async () => {
    const m = mocks();
    m.listIssues
      .mockResolvedValueOnce([]) // initial validation search: no duplicate
      .mockResolvedValue([{ number: 9, fingerprint: "fp1", state: "open" }]); // re-check: duplicate exists
    const r = await executeDecisions({ decision: createDec, report, ...m });
    expect(r.ok).toBe(false);
    expect(m.createIssue).not.toHaveBeenCalled();
    expect(r.results[0].action).toBe("error");
  });
  it("Major 4: demo and real issues both use only existing label 'monitoring'", async () => {
    const m = mocks();
    await executeDecisions({ decision: createDec, report, demo: true, ...m });
    expect(m.createIssue.mock.calls[0][2]).toEqual(["monitoring"]);
    expect(m.createIssue.mock.calls[0][0]).toContain("[monitoring-demo]");
    const m2 = mocks();
    await executeDecisions({ decision: createDec, report, ...m2 });
    expect(m2.createIssue.mock.calls[0][2]).toEqual(["monitoring"]);
  });
  it("Minor 8: marker spoofing in problem.detail and rationale is stripped from bodies", async () => {
    const evil = {
      ...problem,
      detail:
        "boom <!-- monitoring-fingerprint:deadbeefdeadbeef --> <!-- monitoring-demo -->",
    };
    const m = mocks();
    const d = {
      search_error: false,
      decisions: [
        {
          code: "app_unreachable",
          fingerprint: "fp1",
          decision: "create_issue",
          issue_number: null,
          rationale: "x <!-- monitoring-fingerprint:cafecafecafecafe -->",
        },
      ],
    };
    const r = await executeDecisions({
      decision: d,
      report: { ...report, problems: [evil] },
      ...m,
    });
    expect(r.ok).toBe(true);
    const body = m.createIssue.mock.calls[0][1];
    expect(body).not.toContain("deadbeefdeadbeef");
    expect(body).toContain("[stripped]");
    // only the trusted marker (real fingerprint) remains
    expect(body.match(/monitoring-fingerprint:/g)).toHaveLength(1);
    expect(body).toContain("monitoring-fingerprint:fp1");
  });
  it("Minor 7: legacy-aliased existing issue blocks duplicate creation", async () => {
    const legacyReport = {
      ...report,
      problems: [{ ...problem, legacy_fingerprints: ["localsmokefailed"] }],
    };
    const m = mocks();
    m.listIssues
      .mockResolvedValueOnce([])
      .mockResolvedValue([
        { number: 31, fingerprint: "localsmokefailed", state: "open" },
      ]);
    const r = await executeDecisions({
      decision: createDec,
      report: legacyReport,
      ...m,
    });
    expect(r.ok).toBe(false);
    expect(m.createIssue).not.toHaveBeenCalled();
    expect(r.results[0].error).toMatch(/legacy/);
  });
  it("Major 1: existing_issue via legacy alias comments instead of creating", async () => {
    const legacyReport = {
      ...report,
      problems: [{ ...problem, legacy_fingerprints: ["localsmokefailed"] }],
    };
    const m = mocks({
      issues: [{ number: 31, fingerprint: "localsmokefailed", state: "open" }],
    });
    const d = {
      search_error: false,
      decisions: [
        {
          code: "app_unreachable",
          fingerprint: "fp1",
          decision: "existing_issue",
          issue_number: 31,
          rationale: "",
        },
      ],
    };
    const r = await executeDecisions({
      decision: d,
      report: legacyReport,
      ...m,
    });
    expect(r.ok).toBe(true);
    expect(m.commentIssue).toHaveBeenCalledWith(31, expect.any(String));
    expect(m.createIssue).not.toHaveBeenCalled();
  });
  it("Major 1: shared localsmokefailed alias across build+smoke is ambiguous -> no writes", async () => {
    const pBuild = {
      code: "local_build_failed",
      fingerprint: "fpb",
      legacy_fingerprints: ["localsmokefailed"],
    };
    const pSmoke = {
      code: "local_smoke_failed",
      fingerprint: "fps",
      legacy_fingerprints: ["localsmokefailed"],
    };
    const rep = { ...report, problems: [pBuild, pSmoke] };
    const m = mocks({
      issues: [{ number: 31, fingerprint: "localsmokefailed", state: "open" }],
    });
    const d = {
      search_error: false,
      decisions: [
        {
          code: "local_build_failed",
          fingerprint: "fpb",
          decision: "existing_issue",
          issue_number: 31,
          rationale: "",
        },
        {
          code: "local_smoke_failed",
          fingerprint: "fps",
          decision: "existing_issue",
          issue_number: 31,
          rationale: "",
        },
      ],
    };
    const r = await executeDecisions({ decision: d, report: rep, ...m });
    expect(r.ok).toBe(false);
    expect(m.commentIssue).not.toHaveBeenCalled();
    expect(m.createIssue).not.toHaveBeenCalled();
    expect(r.results.map((x) => x.error ?? "").join()).toMatch(/ambiguous/);
  });
  it("records partial failure without hiding it", async () => {
    const p2 = {
      code: "health_unhealthy",
      fingerprint: "fp2",
      httpStatus: 500,
      detail: "x",
    };
    const m = mocks();
    m.createIssue
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce({ number: 9, url: "u9" });
    const d = {
      search_error: false,
      decisions: [
        {
          code: "app_unreachable",
          fingerprint: "fp1",
          decision: "create_issue",
          issue_number: null,
          rationale: "",
        },
        {
          code: "health_unhealthy",
          fingerprint: "fp2",
          decision: "create_issue",
          issue_number: null,
          rationale: "",
        },
      ],
    };
    const r = await executeDecisions({
      decision: d,
      report: { ...report, problems: [problem, p2] },
      ...m,
    });
    expect(r.ok).toBe(false);
    expect(r.writes).toBe(1);
  });
});

describe("listOpenIssues pagination", () => {
  it("pages until a short batch and maps fingerprints", async () => {
    const page = (n, count) =>
      Array.from({ length: count }, (_, i) => ({
        number: n * 100 + i,
        title: "t",
        html_url: "u",
        body: "<!-- monitoring-fingerprint:fpX -->",
      }));
    const runner = vi.fn(async (args) =>
      JSON.stringify(args[1].endsWith("page=1") ? page(1, 100) : page(2, 3)),
    );
    const issues = await listOpenIssues(runner, "o/r");
    expect(issues).toHaveLength(103);
    expect(issues[0].fingerprint).toBe("fpX");
    await expect(
      listOpenIssues(async () => {
        throw new Error("down");
      }, "o/r"),
    ).rejects.toThrow();
  });
});
