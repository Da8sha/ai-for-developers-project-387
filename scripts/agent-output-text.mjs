#!/usr/bin/env node
// Writes the agent's final text (from `text` events of --format json
// stdout) to a file. Shared logic with the decision extractor
// (validate-agent-decision.mjs) — no inline duplication in workflow.
import { readFile, writeFile } from "node:fs/promises";

import { textFromEvents } from "./validate-agent-decision.mjs";

const [rawPath, outPath] = process.argv.slice(2);
try {
  const events = (await readFile(rawPath, "utf8"))
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      try {
        return JSON.parse(l);
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  await writeFile(outPath, textFromEvents(events));
} catch {
  await writeFile(outPath, "").catch(() => {});
}
