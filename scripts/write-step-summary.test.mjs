import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { STATIC_SUMMARY, writeStepSummary } from "./write-step-summary.mjs";

const env = {
  APP_URL: "https://user:p4ss@example.invalid/app",
  GH_TOKEN: "gho_faketokenvalue123456",
};

async function setup(reportContent) {
  const dir = await mkdtemp(path.join(tmpdir(), "summary-"));
  const pub = path.join(dir, "publish");
  await mkdir(pub);
  if (reportContent !== undefined)
    await writeFile(path.join(pub, "report.md"), reportContent);
  return { pub, summary: path.join(dir, "summary.md") };
}

describe("writeStepSummary (Blocker: summary only from guard-passed copies)", () => {
  it("clean report is published verbatim", async () => {
    const { pub, summary } = await setup(
      "# Monitoring report\n\nStatus success <APP_URL>\n",
    );
    const r = await writeStepSummary({
      publishDir: pub,
      summaryPath: summary,
      env,
    });
    expect(r.published).toBe(true);
    expect(await readFile(summary, "utf8")).toContain("Status success");
  });
  it("standard-format token in HTTP body => static message, token absent", async () => {
    const { pub, summary } = await setup("body ghp_1234567890abcdefghij end");
    const r = await writeStepSummary({
      publishDir: pub,
      summaryPath: summary,
      env,
    });
    expect(r.published).toBe(false);
    const out = await readFile(summary, "utf8");
    expect(out).toBe(STATIC_SUMMARY);
    expect(out).not.toContain("ghp_");
  });
  it("non-prefixed secret value (exact env token) => static message", async () => {
    const { pub, summary } = await setup("leak gho_faketokenvalue123456 here");
    await writeStepSummary({ publishDir: pub, summaryPath: summary, env });
    const out = await readFile(summary, "utf8");
    expect(out).toBe(STATIC_SUMMARY);
    expect(out).not.toContain("faketokenvalue");
  });
  it("APP_URL parts in report => static message", async () => {
    const { pub, summary } = await setup("host example.invalid responded p4ss");
    await writeStepSummary({ publishDir: pub, summaryPath: summary, env });
    expect(await readFile(summary, "utf8")).toBe(STATIC_SUMMARY);
  });
  it("guard exception => static message only", async () => {
    const { pub, summary } = await setup("anything");
    await writeStepSummary({
      publishDir: pub,
      summaryPath: summary,
      env,
      scan: () => {
        throw new Error("boom");
      },
    });
    expect(await readFile(summary, "utf8")).toBe(STATIC_SUMMARY);
  });
  it("missing publish report => static message", async () => {
    const { pub, summary } = await setup(undefined);
    await writeStepSummary({ publishDir: pub, summaryPath: summary, env });
    expect(await readFile(summary, "utf8")).toBe(STATIC_SUMMARY);
  });
});
