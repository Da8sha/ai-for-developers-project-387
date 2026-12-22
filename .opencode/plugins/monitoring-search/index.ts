import { readFileSync } from "node:fs";

import { Plugin } from "@opencode/plugin";

// DIAGNOSTIC ONLY (branch diag/custom-tool-check): registers ONE custom tool
// `monitoring_search_by_fingerprint` (namespace monitoring, name search ->
// tools.monitoring.search in code mode). Fixture-backed: reads the JSON file
// at MONITORING_SEARCH_FIXTURE (set by the diagnostic workflow). Production
// variant would call listOpenIssues() (paginated, current repo only) and
// return only anonymized metadata. No bodies, no arbitrary commands/URLs.
const FP_RE = /^[0-9a-f]{16}$/;

function searchFixture(fingerprint: string) {
  if (!FP_RE.test(fingerprint)) {
    throw new Error(
      `validation_error: fingerprint must match ${FP_RE}, got ${JSON.stringify(fingerprint)}`,
    );
  }
  const fixturePath = process.env.MONITORING_SEARCH_FIXTURE;
  if (!fixturePath) throw new Error("search_error: fixture not configured");
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8"));
  if (fixture.error)
    throw new Error("search_error: search backend unavailable");
  const matches = (fixture.issues ?? [])
    .filter((i: { fingerprint?: string }) => i.fingerprint === fingerprint)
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
  return { fingerprint, matches };
}

export default Plugin.define({
  id: "monitoring-search-diag",
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.namespace({
        name: "monitoring",
        description: "Read-only monitoring issue search tools",
      });
      editor.add({
        name: "search",
        description:
          "Search open monitoring issues by exact fingerprint in this repository. " +
          "Returns only anonymized metadata (number, title, url, fingerprint) of matches. " +
          "Throws search_error if the search backend is unavailable.",
        input: {
          type: "object",
          properties: {
            fingerprint: { type: "string", pattern: "^[0-9a-f]{16}$" },
          },
          required: ["fingerprint"],
          additionalProperties: false,
        },
        options: { namespace: "monitoring", codemode: true },
        execute: async (input: { fingerprint: string }) => {
          const result = searchFixture(input.fingerprint);
          return { content: JSON.stringify(result) };
        },
      });
    });
  },
});
