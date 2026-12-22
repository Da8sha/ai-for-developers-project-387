import { readFileSync } from "node:fs";

import { tool } from "@opencode-ai/plugin";

// Diagnostic custom tool (feat branch diag/custom-tool-check, NOT production).
// Reads a FIXTURE search result from MONITORING_SEARCH_FIXTURE (JSON file
// path in env, set by the diagnostic workflow). In production this would call
// listOpenIssues() from scripts/monitoring-executor.mjs via gh REST with
// pagination, restricted to the current repository, returning only
// anonymized metadata. Here: no network, no real Issues, no bodies returned.
export default tool({
  description:
    "Search open monitoring issues by exact fingerprint in this repository. " +
    "Returns only anonymized metadata (number, title, url, fingerprint) of matches. " +
    "Throws a search_error if the search backend is unavailable.",
  args: {
    fingerprint: tool.schema
      .string()
      .regex(/^[0-9a-f]{16}$/, "fingerprint must be 16 lowercase hex chars"),
  },
  async execute(args) {
    const fixturePath = process.env.MONITORING_SEARCH_FIXTURE;
    if (!fixturePath) throw new Error("search_error: fixture not configured");
    const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
    if (fixture.error)
      throw new Error("search_error: search backend unavailable");
    const matches = (fixture.issues ?? [])
      .filter(
        (i: { fingerprint?: string }) => i.fingerprint === args.fingerprint,
      )
      .map(
        (i: {
          number: number;
          title: string;
          url: string;
          fingerprint: string;
        }) => ({
          number: i.number,
          title: i.title,
          url: i.url,
          fingerprint: i.fingerprint,
        }),
      );
    return JSON.stringify({ fingerprint: args.fingerprint, matches });
  },
});
