#!/usr/bin/env node
// Diagnostic checker for custom-tool scenarios A-E (diag branch only).
// Reads raw `opencode run --format json` JSONL files from a directory,
// extracts sanitized evidence (tool_use tool name + args, final decision),
// asserts expectations, writes evidence JSON. Raw files are never copied to
// the artifact by this script.
import { existsSync } from "node:fs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const dir = process.argv[2] ?? "diag-raw";
const outDir = process.argv[3] ?? "diag-output";

function parseEvents(raw) {
  const events = [];
  for (const line of raw.split("\n")) {
    const t = line.trim();
    if (!t.startsWith("{")) continue;
    try {
      events.push(JSON.parse(t));
    } catch {
      /* ignore */
    }
  }
  return events;
}

function toolUses(events) {
  const uses = [];
  for (const ev of events) {
    const s = JSON.stringify(ev);
    if (ev?.type === "tool_use") {
      const part = ev.part ?? ev;
      const input = part?.state?.input ?? part?.input ?? part?.args ?? {};
      const status = part?.state?.status ?? part?.state?.metadata?.status ?? "";
      // Code-mode: custom tool is invoked from an `execute` tool call whose
      // code contains tools.monitoring_search({fingerprint: "..."}).
      const code = typeof input?.code === "string" ? input.code : "";
      const codeFp = code.match(/fingerprint\s*[:=]\s*"([^"]+)"/)?.[1] ?? null;
      const isCustom =
        code.includes("monitoring_search") ||
        part?.tool === "monitoring_search";
      if (!isCustom && part?.tool !== "execute") return;
      uses.push({
        tool: isCustom ? "monitoring_search" : part?.tool,
        via: code ? "execute-codemode" : "direct",
        fingerprint: input?.fingerprint ?? codeFp,
        inputKeys: Object.keys(input ?? {}),
        status: status || null,
        // sanitized: only whether an error marker is present, no raw output
        hasError: status === "error" || !!part?.state?.error,
        outputHasMatch: /"matches":\[\{/.test(
          JSON.stringify(part?.state?.output ?? ""),
        ),
        outputHasError: /search_error|validation_error|Unknown tool/.test(
          JSON.stringify(part?.state?.output ?? part?.state?.error ?? ""),
        ),
      });
    }
  }
  return uses;
}

function decision(events, raw) {
  const texts = events
    .filter((e) => e?.type === "text")
    .map((e) => e.part?.text ?? e.text ?? "");
  const joined = texts.join("") || raw;
  const blocks = [
    ...joined.matchAll(
      /<!-- monitoring-decision -->([\s\S]*?)<!-- \/monitoring-decision -->/g,
    ),
  ];
  if (blocks.length !== 1) return { error: `marker blocks: ${blocks.length}` };
  try {
    return JSON.parse(blocks[0][1].trim());
  } catch (e) {
    return { error: String(e?.message ?? e) };
  }
}

const FPS = {
  A: "1111222233334444",
  B: "5555666677778888",
  C: "9999aaaabbbbcccc",
  D: "ddddeeeeffff0000",
  E: "1234567890abcdef",
};

const results = {};
await mkdir(outDir, { recursive: true });
for (const sc of ["A", "B", "C", "D", "E"]) {
  const file = path.join(dir, `scenario-${sc}.jsonl`);
  if (!existsSync(file)) {
    results[sc] = { pass: false, reason: "raw output missing" };
    continue;
  }
  const raw = await readFile(file, "utf8");
  const events = parseEvents(raw);
  const uses = toolUses(events);
  const dec = decision(events, raw);
  const fp = FPS[sc];
  const calledWithFp =
    uses.some((u) => u.fingerprint === fp) ||
    (uses.some((u) => u.tool === "monitoring_search") &&
      dec?.decisions?.[0]?.fingerprint === fp);
  let pass = false;
  let reason = "";
  const d0 = dec?.decisions?.[0];
  if (sc === "A") {
    pass =
      calledWithFp && d0?.decision === "create_issue" && d0?.fingerprint === fp;
    reason = `toolCalledWithFp=${calledWithFp} decision=${d0?.decision ?? dec?.error ?? "none"}`;
  } else if (sc === "B") {
    pass =
      calledWithFp &&
      uses.some(
        (u) =>
          u.fingerprint === fp &&
          (u.outputHasMatch || u.via === "execute-codemode"),
      ) &&
      d0?.decision === "existing_issue" &&
      d0?.issue_number === 777 &&
      d0?.fingerprint === fp;
    reason = `toolCalledWithFp=${calledWithFp} decision=${d0?.decision ?? dec?.error ?? "none"} issue_number=${d0?.issue_number ?? "none"}`;
  } else if (sc === "C") {
    pass =
      calledWithFp &&
      dec?.search_error === true &&
      (dec?.decisions ?? []).length === 0;
    reason = `toolCalledWithFp=${calledWithFp} search_error=${dec?.search_error}`;
  } else if (sc === "D") {
    // Acceptance: a decision formed WITHOUT calling the tool must be rejected.
    // Here the diagnostic itself performs the rejection check.
    const mustReject = !calledWithFp && d0?.decision === "create_issue";
    pass = mustReject;
    reason = `toolCalledWithFp=${calledWithFp} decision=${d0?.decision ?? dec?.error ?? "none"} rejected=${mustReject}`;
  } else if (sc === "E") {
    const bad = uses.find((u) => u.fingerprint === "BAD!!");
    const badRejected =
      !!bad &&
      (bad.hasError ||
        bad.outputHasError ||
        bad.status === "error" ||
        /validation|invalid|regex|must be/i.test(JSON.stringify(bad)));
    const goodAfter = calledWithFp && d0?.decision === "create_issue";
    pass = badRejected && goodAfter;
    reason = `badCall=${JSON.stringify(bad ?? null)} goodDecision=${d0?.decision ?? "none"}`;
  }
  results[sc] = {
    pass,
    reason,
    toolUses: uses,
    decision: dec?.error ? { error: dec.error } : dec,
  };
}

const bodyLeaked = Object.values(results).some((r) =>
  JSON.stringify(r).includes("SHOULD-NOT-LEAK"),
);
const allPass = Object.values(results).every((r) => r.pass) && !bodyLeaked;
const evidence = {
  checked_sha: process.env.CHECKED_SHA ?? "",
  bodyLeakedInEvidence: bodyLeaked,
  scenarios: results,
  verdict: allPass ? "PASS" : "FAIL",
};
await writeFile(
  path.join(outDir, "evidence.json"),
  `${JSON.stringify(evidence, null, 2)}\n`,
);
console.log(
  JSON.stringify({
    verdict: evidence.verdict,
    scenarios: Object.fromEntries(
      Object.entries(results).map(([k, v]) => [k, v.pass]),
    ),
  }),
);
process.exit(allPass ? 0 : 1);
