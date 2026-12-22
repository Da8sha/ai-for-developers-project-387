import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";

import { Plugin } from "@opencode/plugin";

import {
  journalEntry,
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
        execute: async (input: { fingerprint: string }) => {
          const journalPath = process.env.MONITORING_SEARCH_JOURNAL;
          const key = process.env.MONITORING_JOURNAL_KEY ?? "";
          const repo = process.env.GH_REPO ?? "";
          const allowed = new Set(
            (process.env.MONITORING_ALLOWED_FPS ?? "")
              .split(",")
              .filter(Boolean),
          );
          const record = async (
            result: string,
            issueNumbers: number[] = [],
          ) => {
            if (!journalPath || !key) return;
            let prevHash = "GENESIS";
            let seq = 1;
            try {
              const lines = readFileSync(journalPath, "utf8")
                .trim()
                .split("\n")
                .filter(Boolean);
              if (lines.length) {
                const last = JSON.parse(lines[lines.length - 1]);
                prevHash = last.mac;
                seq = lines.length + 1;
              }
            } catch {
              /* empty journal: genesis */
            }
            const entry = journalEntry(seq, prevHash, key, {
              fingerprint: input.fingerprint,
              result,
              issueNumbers,
            });
            const { appendFileSync } = await import("node:fs");
            appendFileSync(journalPath, `${JSON.stringify(entry)}\n`);
          };
          try {
            const result = await searchByFingerprint(input.fingerprint, {
              repo,
              allowed,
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
            await record(
              "ok",
              result.matches.map((m: { number: number }) => m.number),
            );
            return { content: JSON.stringify(result) };
          } catch (err) {
            await record(
              `error:${String((err as Error)?.message ?? err).slice(0, 120)}`,
            );
            throw err;
          }
        },
      });
    });
  },
});
