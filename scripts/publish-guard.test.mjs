import { existsSync } from "node:fs";
import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { publishGuarded } from "./publish-guard.mjs";

const env = { APP_URL: "https://user:p4ss@example.invalid/app" };

async function setup(files) {
  const work = await mkdtemp(path.join(tmpdir(), "pub-work-"));
  const pub = path.join(
    path.dirname(work),
    `pub-out-${Math.floor(Math.random() * 1e9)}`,
  );
  for (const [name, content] of Object.entries(files)) {
    await writeFile(path.join(work, name), content);
  }
  return { work, pub };
}

async function listing(dir) {
  try {
    return await readdir(dir);
  } catch {
    return [];
  }
}

describe("publishGuarded atomic (Major 3 / Blocker regression)", () => {
  it("tainted file: NOTHING is published (atomic set), clean file also withheld", async () => {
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
    expect(r.published).toEqual([]);
    expect(await listing(pub)).toEqual([]);
    expect(existsSync(path.join(pub, "clean.txt"))).toBe(false);
  });
  it("scanner throws on SECOND file: neither first nor second remains in publish dir", async () => {
    const { work, pub } = await setup({
      "a.txt": "first ok",
      "b.txt": "second",
    });
    let calls = 0;
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["a.txt", "b.txt"],
      env,
      scan: (_text) => {
        calls++;
        if (calls === 2) throw new Error("scanner boom");
        return null;
      },
    });
    expect(r.ok).toBe(false);
    expect(r.guardError).toBe(true);
    expect(await listing(pub)).toEqual([]);
    expect(existsSync(`${pub}.staging`)).toBe(false);
  });
  it("copy/read error mid-set publishes nothing (directory instead of file)", async () => {
    const { work, pub } = await setup({ "a.txt": "first ok" });
    await mkdir(path.join(work, "b.txt"));
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["a.txt", "b.txt"],
      env,
    });
    expect(r.ok).toBe(false);
    expect(await listing(pub)).toEqual([]);
  });
  it("stale files from a previous attempt are wiped on failure", async () => {
    const { work, pub } = await setup({ "a.txt": "ok" });
    await mkdir(pub, { recursive: true });
    await writeFile(path.join(pub, "stale.txt"), "old");
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["a.txt"],
      env,
      scan: () => {
        throw new Error("boom");
      },
    });
    expect(r.ok).toBe(false);
    expect(await listing(pub)).toEqual([]);
  });
  it("symlink escaping work dir aborts publication", async () => {
    const { work, pub } = await setup({ "a.txt": "ok" });
    const outside = path.join(
      tmpdir(),
      `outside-${Math.floor(Math.random() * 1e9)}.txt`,
    );
    await writeFile(outside, "outside secret");
    let linked = true;
    try {
      await symlink(outside, path.join(work, "link.txt"));
    } catch {
      linked = false; // Windows without symlink privilege: exercised on CI (ubuntu)
    }
    if (!linked) return;
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["a.txt", "link.txt"],
      env,
    });
    expect(r.ok).toBe(false);
    expect(await listing(pub)).toEqual([]);
  });
  it("Major 1: execute-result.json with secret in results[].error is withheld", async () => {
    const result = {
      ok: false,
      writes: 1, // writes may have happened — record honestly, publish nothing
      results: [
        {
          fingerprint: "fp1",
          action: "error",
          error: "gh failed gho_faketokenvalue123456",
        },
      ],
      errors: ["gh failed gho_faketokenvalue123456"],
    };
    const { work, pub } = await setup({
      "execute-result.json": JSON.stringify(result),
    });
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["execute-result.json"],
      env: { ...env, GH_TOKEN: "gho_faketokenvalue123456" },
    });
    expect(r.ok).toBe(false);
    expect(await listing(pub)).toEqual([]);
  });
  it("all clean: full set published", async () => {
    const { work, pub } = await setup({ "a.txt": "one", "b.txt": "two" });
    const r = await publishGuarded({
      workDir: work,
      publishDir: pub,
      files: ["a.txt", "b.txt"],
      env,
    });
    expect(r.ok).toBe(true);
    expect((await listing(pub)).sort()).toEqual(["a.txt", "b.txt"]);
    expect(await readFile(path.join(pub, "b.txt"), "utf8")).toBe("two");
  });
});
