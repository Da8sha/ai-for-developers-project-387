import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { Plugin } from "@opencode/plugin";

import {
  appendJournalEntrySync,
  searchByFingerprint,
} from "../../../scripts/monitoring-search-core.mjs";

const execFileP = promisify(execFile);

// Production custom tool (spec #40 §4): the AGENT calls
// tools.monitoring.search({fingerprint}) itself after reading the report.
// Trusted host code (this plugin) performs the search with a read-only
// token from env; the model supplies ONLY a fingerprint that must belong
// to the current report (MONITORING_ALLOWED_FPS). Every attempt (ok or
// error) is appended to the HMAC-chained journal at
// MONITORING_SEARCH_JOURNAL by this trusted code — the model cannot write
// or forge journal entries. Returns only {number,url,fingerprint} matches.
export default Plugin.define({
  id: "monitoring-search",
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
          "Returns only anonymized metadata (number, url, fingerprint) of matches; " +
          "no titles or bodies. Throws search_error if search fails.",
        input: {
          type: "object",
          properties: {
            fingerprint: { type: "string", pattern: "^[0-9a-f]{16}$" },
          },
          required: ["fingerprint"],
          additionalProperties: false,
        },
        options: { namespace: "monitoring", codemode: true },
        execute: async (rawInput: unknown) => {
          const input = rawInput as { fingerprint: string };
          const journalPath = process.env.MONITORING_SEARCH_JOURNAL;
          const key = process.env.MONITORING_JOURNAL_KEY ?? "";
          const repo = process.env.GH_REPO ?? "";
          const allowed = new Set(
            (process.env.MONITORING_ALLOWED_FPS ?? "")
              .split(",")
              .filter(Boolean),
          );
          // Fully synchronous append: read-last + seq/prevHash + append run
          // without awaiting, so parallel tool calls cannot interleave.
          const record = (result: string, issueNumbers: number[] = []) => {
            if (!journalPath || !key) return;
            appendJournalEntrySync(journalPath, key, {
              fingerprint: input.fingerprint,
              result,
              issueNumbers,
            });
          };
          let aliases: Record<string, string[]> = {};
          try {
            aliases = JSON.parse(process.env.MONITORING_LEGACY_MAP ?? "{}");
          } catch {
            aliases = {};
          }
          try {
            const result = await searchByFingerprint(input.fingerprint, {
              repo,
              allowed,
              aliases,
              runner: async (args: string[]) => {
                const { stdout } = await execFileP(
                  process.env.GH_BIN ?? "gh",
                  args,
                  {
                    env: process.env,
                    maxBuffer: 10 * 1024 * 1024,
                  },
                );
                return stdout;
              },
            });
            record(
              "ok",
              result.matches.map((m: { number: number }) => m.number),
            );
            return { content: JSON.stringify(result) };
          } catch (err) {
            record(
              `error:${String((err as Error)?.message ?? err).slice(0, 120)}`,
            );
            throw err;
          }
        },
      });
    });
  },
});
