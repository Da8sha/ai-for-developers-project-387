#!/usr/bin/env node
// Executes a validated agent decision. GitHub API operations are NOT atomic:
// decisions are processed sequentially and partial failures are collected in
// the result (exit 1) instead of being hidden. No Issue is closed/deleted,
// and the agent's decision is never substituted.

import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";

import { fingerprintMarker, maskSecret } from "./monitoring-common.mjs";
import { scanText, stripMarkerSpoofing } from "./secret-guard.mjs";
import { validateDecision } from "./validate-agent-decision.mjs";

const execFileP = promisify(execFile);

export function extractFingerprint(body) {
  const m = String(body ?? "").match(
    /<!-- monitoring-fingerprint:([^\s>]+) -->/,
  );
  return m ? m[1] : null;
}

// Full pagination over open issues via REST (per_page=100). A search error
// throws — it is never treated as "no issues".
export async function listOpenIssues(runner, repo) {
  const issues = [];
  for (let page = 1; ; page++) {
    const out = await runner([
      "api",
      `repos/${repo}/issues?state=open&per_page=100&page=${page}`,
    ]);
    const batch = JSON.parse(out);
    if (!Array.isArray(batch))
      throw new Error("unexpected issues API response");
    for (const issue of batch) {
      if (issue.pull_request) continue;
      issues.push({
        number: issue.number,
        title: issue.title,
        url: issue.html_url,
        fingerprint: extractFingerprint(issue.body),
        state: "open",
      });
    }
    if (batch.length < 100) return issues;
  }
}

export function issueBody(problem, report, { demo = false, runUrl = "" } = {}) {
  const lines = [
    fingerprintMarker(problem.fingerprint),
    ...(demo ? ["<!-- monitoring-demo -->"] : []),
    "",
    `## Monitoring problem: ${problem.code}`,
    "",
    `- Application: <APP_URL>`,
    `- HTTP status: ${problem.httpStatus || "n/a"}`,
    `- Detail: ${stripMarkerSpoofing(problem.detail ?? "")}`,
    `- Fingerprint: ${problem.fingerprint}`,
    `- Checked SHA: ${report.checked_sha ?? ""}`,
    `- Detected at (UTC): ${report.checked_at ?? ""}`,
    ...(runUrl ? [`- Run: ${runUrl}`] : []),
  ];
  return `${lines.join("\n")}\n`;
}

export async function executeDecisions({
  decision,
  report,
  listIssues,
  createIssue,
  commentIssue,
  demo = false,
  runUrl = "",
}) {
  const results = [];
  // Initial facts for whole-decision validation (before ANY write).
  const initial = await listIssues();
  const validation = validateDecision(decision, report, initial);
  if (!validation.ok) {
    return { ok: false, errors: validation.errors, results, writes: 0 };
  }
  if (decision.search_error === true) {
    return { ok: true, errors: [], results, writes: 0, searchError: true };
  }
  const byFp = new Map((report.problems ?? []).map((p) => [p.fingerprint, p]));
  let writes = 0;
  for (const d of decision.decisions) {
    const problem = byFp.get(d.fingerprint);
    try {
      if (d.decision === "existing_issue") {
        const fresh = await listIssues();
        const aliases = problem.legacy_fingerprints ?? [];
        const shared = aliases.some((a) =>
          (report.problems ?? []).some(
            (p) => p !== problem && (p.legacy_fingerprints ?? []).includes(a),
          ),
        );
        const target = fresh.find(
          (i) =>
            i.number === d.issue_number &&
            (i.fingerprint === d.fingerprint ||
              aliases.includes(i.fingerprint)),
        );
        if (target && shared && aliases.includes(target.fingerprint)) {
          throw new Error(
            "ambiguous legacy alias shared by multiple problems; refusing unsafe execution",
          );
        }
        if (!target)
          throw new Error(
            `existing_issue #${d.issue_number} not found with fingerprint`,
          );
        await commentIssue(
          target.number,
          issueCommentBody(problem, d, { demo, runUrl }),
        );
        writes++;
        results.push({
          fingerprint: d.fingerprint,
          action: "comment",
          issue_number: target.number,
        });
      } else if (d.decision === "create_issue") {
        // Deterministic re-check immediately before creation.
        const fresh = await listIssues();
        const legacyHit = fresh.find((i) =>
          (problem.legacy_fingerprints ?? []).includes(i.fingerprint),
        );
        if (legacyHit) {
          throw new Error(
            `contradiction: legacy issue #${legacyHit.number} matches fingerprint alias, refusing duplicate`,
          );
        }
        if (fresh.some((i) => i.fingerprint === d.fingerprint)) {
          throw new Error(
            "contradiction: duplicate appeared before create_issue",
          );
        }
        const created = await createIssue(
          demo
            ? `[monitoring-demo] Monitoring: ${problem.code}`
            : `Monitoring: ${problem.code}`,
          issueBody(problem, report, { demo, runUrl }),
          ["monitoring"],
        );
        writes++;
        results.push({
          fingerprint: d.fingerprint,
          action: "create",
          issue_number: created.number,
          url: created.url,
        });
      } else {
        throw new Error(`unsupported decision ${d.decision}`);
      }
    } catch (err) {
      results.push({
        fingerprint: d.fingerprint,
        action: "error",
        error: String(err?.message ?? err),
      });
    }
  }
  const failed = results.filter((r) => r.action === "error");
  return {
    ok: failed.length === 0,
    errors: failed.map((r) => r.error),
    results,
    writes,
  };
}

export function issueCommentBody(
  problem,
  decision,
  { demo = false, runUrl = "" } = {},
) {
  return [
    fingerprintMarker(problem.fingerprint),
    ...(demo ? ["<!-- monitoring-demo -->"] : []),
    "",
    `Monitoring update: ${problem.code} (fingerprint ${problem.fingerprint})`,
    "",
    `- Detail: ${stripMarkerSpoofing(problem.detail ?? "")}`,
    `- Agent rationale: ${stripMarkerSpoofing(String(decision.rationale ?? "").slice(0, 500))}`,
    ...(runUrl ? [`- Run: ${runUrl}`] : []),
    "",
  ].join("\n");
}

async function ghRunner(args) {
  const masked = args.map((a) => maskSecret(a, process.env.APP_URL ?? ""));
  const { stdout } = await execFileP(process.env.GH_BIN ?? "gh", masked, {
    env: process.env,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout;
}

if (process.argv[1]?.endsWith("monitoring-executor.mjs")) {
  const [decisionPath, reportPath, outPath] = process.argv.slice(2);
  const repo = process.env.GH_REPO ?? "";
  const secret = process.env.APP_URL ?? "";
  const safe = (t) => maskSecret(t ?? "", secret);
  try {
    const decision = JSON.parse(await readFile(decisionPath, "utf8"));
    const report = JSON.parse(await readFile(reportPath, "utf8"));
    const demo = report.demo === true || process.env.MONITORING_DEMO === "true";
    const result = await executeDecisions({
      decision,
      report: {
        ...report,
        problems: (report.problems ?? []).map((p) => ({
          ...p,
          detail: safe(p.detail),
          url: safe(p.url),
        })),
      },
      demo,
      runUrl: process.env.RUN_URL ?? "",
      listIssues: () => listOpenIssues(ghRunner, repo),
      createIssue: async (title, body, labels) => {
        if (scanText(safe(body)))
          throw new Error(
            "secret-guard: tainted issue body, refusing to create",
          );
        const out = await ghRunner([
          "issue",
          "create",
          "--title",
          safe(title),
          "--label",
          labels.join(","),
          "--body",
          safe(body),
        ]);
        const url = String(out).trim();
        const m = url.match(/\/(\d+)\s*$/);
        return { number: m ? Number(m[1]) : null, url };
      },
      commentIssue: async (number, body) => {
        if (scanText(safe(body)))
          throw new Error(
            "secret-guard: tainted comment body, refusing to comment",
          );
        await ghRunner([
          "issue",
          "comment",
          String(number),
          "--body",
          safe(body),
        ]);
      },
    });
    if (outPath)
      await writeFile(outPath, `${JSON.stringify(result, null, 2)}\n`);
    console.log(
      JSON.stringify({
        ok: result.ok,
        writes: result.writes,
        results: result.results,
      }),
    );
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.log(
      JSON.stringify({
        ok: false,
        errors: [safe(String(err?.message ?? err))],
      }),
    );
    process.exit(1);
  }
}
