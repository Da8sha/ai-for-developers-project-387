import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

// Variant A regression: the agent gets NO file tools, the report reaches it
// only as a secret-guarded excerpt inline in the prompt, and the HMAC search
// journal lives outside the agent workspace (RUNNER_TEMP).
const workflow = readFileSync(
  new URL("../.github/workflows/monitoring.yml", import.meta.url),
  "utf8",
);

describe("monitoring workflow: agent isolation (variant A)", () => {
  it("disables read and all other file/shell tools for the agent", () => {
    expect(workflow).toContain('"read":false');
    expect(workflow).toContain(
      '"action":"read","resource":"*","effect":"deny"',
    );
    expect(workflow).toContain('"permission":{"question":"deny"');
    expect(workflow).toContain('"bash":false');
    expect(workflow).toContain('"edit":false');
  });

  it("delivers the report as an excerpt in the prompt, not via files", () => {
    expect(workflow).toContain("/tmp/report-excerpt.json");
    expect(workflow).toContain(
      "problems: [.problems[] | {code, fingerprint, httpStatus, detail}]",
    );
    expect(workflow).not.toContain(
      "Прочитай monitoring-output/report.md и monitoring-output/result.json",
    );
  });

  it("keeps the search journal outside the agent workspace", () => {
    expect(workflow).toContain(
      "MONITORING_SEARCH_JOURNAL: ${{ runner.temp }}/search-journal.jsonl",
    );
    expect(workflow).toContain(': > "$RUNNER_TEMP/search-journal.jsonl"');
    expect(workflow).not.toContain(
      "MONITORING_SEARCH_JOURNAL: ${{ github.workspace }}",
    );
  });

  it("invokes the agent on problems or manual dispatch, not on scheduled healthy runs (#53)", () => {
    expect(workflow).toContain(
      "(steps.check.outputs.status == 'failure' || github.event_name == 'workflow_dispatch') && steps.cli.outcome == 'success'",
    );
    expect(workflow).toContain(
      "Scheduled healthy run: agent intentionally not invoked",
    );
    expect(workflow).toContain('elif [ "$AGENT_OUTCOME" = "success" ]; then');
    expect(workflow).toContain('if [ "$AGENT_OUTCOME" = "success" ]; then');
  });

  it("keeps the monitoring.search tool and pre-guard gating", () => {
    expect(workflow).toContain("tools.monitoring.search");
    expect(workflow).toContain(
      "steps.pre_guard.outputs.pre_guard == 'success'",
    );
  });
});
