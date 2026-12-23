import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { describe, expect, it } from "vitest";

import {
  decideBudget,
  markerFor,
  normalizeRestComments,
} from "../scripts/oc-budget.mjs";

const execFileAsync = promisify(execFile);
// Реальный формат gh pr view (GraphQL): login без суффикса [bot].
const BOT = "github-actions";

function botComment(body: string) {
  return { author: { login: BOT }, body };
}

function trustedReserve(commentId: number, runId: number, attempt: number) {
  return botComment(markerFor(commentId, runId, attempt));
}

describe("decideBudget: общий бюджет 3 на оба типа комментариев PR", () => {
  it("разрешает первые 3 различные попытки и запрещает четвёртую", () => {
    const comments = [
      // обычный комментарий (issue_comment)
      trustedReserve(101, 9001, 1),
      // построчный комментарий (pull_request_review_comment) — тот же бюджет
      trustedReserve(102, 9002, 1),
      trustedReserve(103, 9003, 1),
    ];
    expect(
      decideBudget({
        comments,
        commentId: 104,
        runId: 9004,
        runAttempt: 1,
        limit: 3,
      }),
    ).toEqual({ allowed: false, reason: "exceeded", used: 3 });
    expect(
      decideBudget({
        comments: comments.slice(0, 2),
        commentId: 104,
        runId: 9004,
        runAttempt: 1,
        limit: 3,
      }),
    ).toEqual({ allowed: true, reason: "reserve", used: 2 });
  });

  it("Re-run того же comment id — новая попытка и новый слот; тот же run_attempt переиспользует слот", () => {
    const comments = [
      trustedReserve(101, 9001, 1),
      trustedReserve(102, 9002, 1),
    ];
    // Re-run: новый attempt того же запуска
    expect(
      decideBudget({
        comments,
        commentId: 101,
        runId: 9001,
        runAttempt: 2,
        limit: 3,
      }),
    ).toEqual({ allowed: true, reason: "reserve", used: 2 });
    // Тот же attempt (повторное исполнение шагов того же запуска) — без нового слота
    expect(
      decideBudget({
        comments,
        commentId: 101,
        runId: 9001,
        runAttempt: 1,
        limit: 3,
      }),
    ).toEqual({ allowed: true, reason: "already-reserved", used: 2 });
    // Re-run после исчерпания бюджета модель не вызывает
    const full = [...comments, trustedReserve(101, 9001, 2)];
    expect(
      decideBudget({
        comments: full,
        commentId: 101,
        runId: 9001,
        runAttempt: 3,
        limit: 3,
      }),
    ).toEqual({ allowed: false, reason: "exceeded", used: 3 });
  });

  it('принимает также REST-формат логина "github-actions[bot]"', () => {
    const comments = [
      {
        author: { login: "github-actions[bot]" },
        body: markerFor(101, 9001, 1),
      },
    ];
    expect(
      decideBudget({
        comments,
        commentId: 102,
        runId: 9002,
        runAttempt: 1,
        limit: 3,
      }),
    ).toEqual({ allowed: true, reason: "reserve", used: 1 });
  });

  it("игнорирует маркеры из пользовательских комментариев", () => {
    const comments = [
      { author: { login: "some-user" }, body: markerFor(201, 1, 1) },
      trustedReserve(101, 9001, 1),
    ];
    expect(
      decideBudget({
        comments,
        commentId: 202,
        runId: 9005,
        runAttempt: 1,
        limit: 3,
      }),
    ).toEqual({ allowed: true, reason: "reserve", used: 1 });
  });
});

describe("normalizeRestComments: пагинируемое чтение REST-комментариев", () => {
  it("маппит user.login в author.login и объединяет страницы без усечения на 100", () => {
    const page = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({
        body: `c${from + i}`,
        user: { login: from + i === 0 ? "github-actions[bot]" : "some-user" },
      }));
    const merged = [
      ...normalizeRestComments(page(0, 100)),
      ...normalizeRestComments(page(100, 5)),
    ];
    expect(merged).toHaveLength(105);
    expect(merged[0].author.login).toBe("github-actions[bot]");
    expect(merged.filter((c) => c.author.login.includes("bot"))).toHaveLength(
      1,
    );
    expect(merged[104].author.login).toBe("some-user");
  });
});

describe("oc-budget.mjs CLI (fail-closed)", () => {
  // Тестовый шов скрипта: OC_BUDGET_FIXTURE/SINK вместо gh.
  async function runCli(envExtra: Record<string, string>, fixture: unknown) {
    const dir = mkdtempSync(join(tmpdir(), "oc-budget-"));
    const fixturePath = join(dir, "fixture.json");
    const sinkPath = join(dir, "sink.txt");
    const outputPath = join(dir, "github-output.txt");
    const summaryPath = join(dir, "github-summary.txt");
    writeFileSync(
      fixturePath,
      typeof fixture === "string" ? fixture : JSON.stringify(fixture),
    );
    writeFileSync(sinkPath, "");
    writeFileSync(outputPath, "");
    writeFileSync(summaryPath, "");
    const script = join(process.cwd(), "scripts", "oc-budget.mjs");
    let code = 0;
    try {
      await execFileAsync(process.execPath, [script], {
        env: {
          ...process.env,
          NODE_ENV: "test",
          IS_PR: "true",
          OC_BUDGET_LIMIT: "3",
          PR_NUMBER: "56",
          COMMENT_ID: "104",
          RUN_ID: "9004",
          RUN_ATTEMPT: "1",
          RUN_URL: "https://example.test/actions/runs/9004",
          OC_BUDGET_FIXTURE: fixturePath,
          OC_BUDGET_SINK: sinkPath,
          GITHUB_OUTPUT: outputPath,
          GITHUB_STEP_SUMMARY: summaryPath,
          ...envExtra,
        },
      });
    } catch (err) {
      code = (err as { code?: number }).code ?? 1;
    }
    return {
      code,
      output: readFileSync(outputPath, "utf8"),
      summary: readFileSync(summaryPath, "utf8"),
      sink: readFileSync(sinkPath, "utf8"),
    };
  }

  const exhaustedFixture = {
    headRefOid: "abc123",
    comments: [
      trustedReserve(101, 9001, 1),
      trustedReserve(102, 9002, 1),
      trustedReserve(103, 9003, 1),
    ],
  };

  it("при исчерпании запрещает модель и сохраняет причину, SHA и ссылку на лог", async () => {
    const res = await runCli({}, exhaustedFixture);
    expect(res.code).toBe(0);
    expect(res.output).toContain("allowed=false");
    expect(res.summary).toContain("3/3");
    expect(res.summary).toContain("abc123");
    expect(res.summary).toContain("https://example.test/actions/runs/9004");
    expect(res.sink).toContain("opencode-command-budget-exceeded: comment-104");
  });

  it("ошибка чтения бюджета запрещает вызов модели (exit 1, allowed=false)", async () => {
    const res = await runCli({}, "not json {{{");
    expect(res.code).toBe(1);
    expect(res.output).toContain("allowed=false");
    expect(res.output).toContain("reason=budget-error");
    expect(res.sink).not.toContain("opencode-command-budget:");
  });

  it("успешный резерв публикует маркер попытки; тот же runAttempt не дублирует", async () => {
    const empty = { headRefOid: "abc123", comments: [] };
    const res = await runCli({}, empty);
    expect(res.code).toBe(0);
    expect(res.output).toContain("allowed=true");
    expect(res.output).toContain("reason=reserve");
    expect(res.sink).toContain(
      "opencode-command-budget: comment-104 run-9004 attempt-1",
    );

    const already = {
      headRefOid: "abc123",
      comments: [trustedReserve(104, 9004, 1)],
    };
    const res2 = await runCli({}, already);
    expect(res2.code).toBe(0);
    expect(res2.output).toContain("reason=already-reserved");
    expect(res2.sink).not.toContain("opencode-command-budget:");
  });

  it("Re-run отклонённого запуска не дублирует комментарий-отказ", async () => {
    const fixture = {
      ...exhaustedFixture,
      comments: [
        ...exhaustedFixture.comments,
        botComment("<!-- opencode-command-budget-exceeded: comment-104 -->"),
      ],
    };
    const res = await runCli({}, fixture);
    expect(res.code).toBe(0);
    expect(res.output).toContain("allowed=false");
    expect(res.sink).not.toContain("opencode-command-budget-exceeded");
  });

  it("ошибка публикации резерва запрещает вызов модели", async () => {
    const res = await runCli(
      { OC_BUDGET_SINK: join(tmpdir(), "oc-budget-no-such-dir", "sink.txt") },
      { headRefOid: "abc123", comments: [] },
    );
    expect(res.code).toBe(1);
    expect(res.output).toContain("allowed=false");
    expect(res.output).toContain("reason=budget-error");
  });

  it("обычный Issue: бюджет не применяется, allowed=true", async () => {
    const res = await runCli({ IS_PR: "false" }, exhaustedFixture);
    expect(res.code).toBe(0);
    expect(res.output).toContain("allowed=true");
    expect(res.output).toContain("reason=not-pr");
  });
});

describe("opencode.yml: бюджет перед моделью, явный allowed", () => {
  const yml = readFileSync(
    join(process.cwd(), ".github/workflows/opencode.yml"),
    "utf8",
  );

  it("лимит 3 и шаг резервирования до Run OpenCode", () => {
    expect(yml).toContain('OC_BUDGET_LIMIT: "3"');
    expect(yml.indexOf("Reserve /oc budget")).toBeLessThan(
      yml.indexOf("Run OpenCode"),
    );
    // Setup Node — после бюджета и гейтится allowed (критерий приёмки п.2);
    // бюджетный скрипт использует предустановленный Node образа runner.
    expect(yml.indexOf("- name: Setup Node.js 24")).toBeGreaterThan(
      yml.indexOf("Reserve /oc budget"),
    );
  });

  it("все шаги к модели требуют allowed == true", () => {
    const steps: Array<[string, string]> = [
      ["Setup Node.js 24", "- name: Setup Node.js 24\n"],
      ["Checkout", "- name: Checkout\n"],
      ["Verify vendored skills", "- name: Verify vendored skills\n"],
      ["Install OpenCode CLI 2.5.1", "- name: Install OpenCode CLI 2.5.1\n"],
      ["Run OpenCode", "- name: Run OpenCode\n"],
    ];
    for (const [label, anchor] of steps) {
      const idx = yml.indexOf(anchor);
      expect(idx, label).toBeGreaterThan(-1);
      expect(yml.slice(idx, idx + 220), label).toContain(
        "steps.budget.outputs.allowed == 'true'",
      );
    }
  });

  it("один concurrency group для обоих типов событий одного PR", () => {
    expect(yml).toContain(
      "group: opencode-${{ github.event.issue.number || github.event.pull_request.number }}",
    );
    expect(yml).toContain("cancel-in-progress: false");
  });
});
