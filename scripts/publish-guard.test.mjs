import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { publishGuarded } from "./publish-guard.mjs";

const env = { APP_URL: "https://user:p4ss@example.invalid/app" };

async function setup(files) {
  const work = await mkdtemp(path.join(tmpdir(), "pub-work-"));
  const pub = await mkdtemp(path.join(tmpdir(), "pub-out-"));
  for (const [name, content] of Object.entries(files)) {
    await writeFile(path.join(work, name), content);
  }
  return { work, pub };
}

describe("publishGuarded (Blocker regression)", () => {
  it("publishes only clean files; tainted file is NOT copied to publish dir", async () => {
    const { work, pub } = await setup({
      "clean.txt": "all good <APP_URL>",
      "tainted.txt": "leak https://user:p4ss@example.invalid/app",
    });
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["clean.txt", "tainted.txt"],
      env,
    });
    expect(r.ok).toBe(false);
    expect(r.published).toEqual(["clean.txt"]);
    expect(r.tainted.map((t) => t.file)).toEqual(["tainted.txt"]);
    expect(existsSync(path.join(pub, "clean.txt"))).toBe(true);
    expect(existsSync(path.join(pub, "tainted.txt"))).toBe(false);
    expect(await readFile(path.join(pub, "clean.txt"), "utf8")).toContain(
      "all good",
    );
  });
  it("guard error publishes nothing", async () => {
    const { work, pub } = await setup({ "clean.txt": "all good" });
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["clean.txt"],
      env,
      scan: () => {
        throw new Error("guard boom");
      },
    });
    expect(r.ok).toBe(false);
    expect(r.guardError).toBe(true);
    expect(r.published).toEqual([]);
    expect(existsSync(path.join(pub, "clean.txt"))).toBe(false);
  });
  it("missing files are skipped, clean set passes", async () => {
    const { work, pub } = await setup({ "a.txt": "ok" });
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["a.txt", "missing.txt"],
      env,
    });
    expect(r.ok).toBe(true);
    expect(r.published).toEqual(["a.txt"]);
  });
});
