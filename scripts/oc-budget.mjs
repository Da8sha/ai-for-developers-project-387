// Бюджет команд /oc на PR: резерв попытки до вызова модели (см. Issue #56).
// Fail-closed: любая ошибка чтения/публикации -> allowed=false, exit 1.
// Учитываются только маркеры от github-actions[bot]; пользовательские
// маркеры в комментариях игнорируются.
//
// Тестовый шов (только для vitest): если задан OC_BUDGET_FIXTURE, script
// читает комментарии из этого JSON-файла, а публикацию резерва/отказа
// записывает в OC_BUDGET_SINK вместо вызова gh. В workflow не задаётся.

import { execFile } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

// gh pr view (GraphQL) отдаёт login "github-actions", REST API —
// "github-actions[bot]"; доверенной считается автоматизация с GITHUB_TOKEN.
export function isTrustedBot(comment) {
  const login = comment?.author?.login ?? "";
  return login.replace(/\[bot\]$/, "") === "github-actions";
}

export const MARKER_PREFIX = "<!-- opencode-command-budget:";
export const EXCEEDED_PREFIX = "<!-- opencode-command-budget-exceeded:";

export function markerFor(commentId, runId, runAttempt) {
  return `${MARKER_PREFIX} comment-${commentId} run-${runId} attempt-${runAttempt} -->`;
}

export function exceededMarkerFor(commentId) {
  return `${EXCEEDED_PREFIX} comment-${commentId} -->`;
}

// Только доверенные маркеры автоматизации; комментарии пользователей — нет.
export function parseTrustedMarkers(comments) {
  const markers = [];
  for (const comment of comments ?? []) {
    if (!isTrustedBot(comment)) continue;
    const body = comment.body ?? "";
    for (const match of body.matchAll(
      /<!-- opencode-command-budget: comment-(\d+) run-(\d+) attempt-(\d+) -->/g,
    )) {
      markers.push({
        commentId: match[1],
        runId: match[2],
        runAttempt: match[3],
      });
    }
  }
  return markers;
}

export function hasExceededNotice(comments, commentId) {
  const marker = exceededMarkerFor(commentId);
  return (comments ?? []).some(
    (c) => isTrustedBot(c) && (c.body ?? "").includes(marker),
  );
}

// Решение по бюджету. Попытка — (commentId, runId, runAttempt): Re-run с новым
// runAttempt тратит новый слот, повтор того же runAttempt слот переиспользует.
export function decideBudget({
  comments,
  commentId,
  runId,
  runAttempt,
  limit,
}) {
  const markers = parseTrustedMarkers(comments);
  const keys = new Set(
    markers.map((m) => `${m.commentId}/${m.runId}/${m.runAttempt}`),
  );
  const ownKey = `${commentId}/${runId}/${runAttempt}`;
  if (keys.has(ownKey))
    return { allowed: true, reason: "already-reserved", used: keys.size };
  if (keys.size >= limit)
    return { allowed: false, reason: "exceeded", used: keys.size };
  return { allowed: true, reason: "reserve", used: keys.size };
}

async function gh(args) {
  // timeout/maxBuffer: зависание gh уходит в fail-closed быстро, а не держит
  // concurrency-группу PR до общего timeout-minutes workflow.
  const { stdout } = await execFileAsync("gh", args, {
    encoding: "utf8",
    timeout: 60_000,
    maxBuffer: 10 * 1024 * 1024,
  });
  return stdout;
}

function writeOutputs(entries) {
  if (!process.env.GITHUB_OUTPUT) return;
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(entries)
      .map(([k, v]) => `${k}=${v}`)
      .join("\n") + "\n",
  );
}

function writeSummary(lines) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}

// Тестовый шов доступен только при явном NODE_ENV=test (vitest его ставит);
// в workflow эта переменная не задаётся, production всегда ходит в gh.
function testSeamEnabled() {
  return process.env.NODE_ENV === "test";
}

// REST issue-комментарии -> внутренний формат {body, author:{login}}.
export function normalizeRestComments(items) {
  return (items ?? []).map((c) => ({
    body: c.body ?? "",
    author: { login: c.user?.login ?? "" },
  }));
}

async function fetchPrData(prNumber) {
  if (testSeamEnabled() && process.env.OC_BUDGET_FIXTURE) {
    return JSON.parse(readFileSync(process.env.OC_BUDGET_FIXTURE, "utf8"));
  }
  // Пагинация обязательна: `gh pr view --json comments` молча обрезает
  // выборку на 100 и на длинных PR бюджет превращался бы в fail-open.
  const repo = process.env.GH_REPO;
  const comments = [];
  for (let page = 1; page <= 20; page += 1) {
    const raw = await gh([
      "api",
      `repos/${repo}/issues/${prNumber}/comments?per_page=100&page=${page}`,
    ]);
    const items = JSON.parse(raw);
    comments.push(...normalizeRestComments(items));
    if (!Array.isArray(items) || items.length < 100) break;
    if (page === 20) throw new Error("Превышен предел пагинации комментариев");
  }
  const headRaw = await gh([
    "pr",
    "view",
    String(prNumber),
    "--json",
    "headRefOid",
  ]);
  return { comments, headRefOid: JSON.parse(headRaw).headRefOid };
}

async function publishComment(prNumber, body) {
  if (testSeamEnabled() && process.env.OC_BUDGET_SINK) {
    appendFileSync(process.env.OC_BUDGET_SINK, body + "\n---\n");
    return;
  }
  await gh(["pr", "comment", String(prNumber), "--body", body]);
}

async function main() {
  const env = process.env;
  // Обычные Issue бюджетом не ограничиваются.
  if (env.IS_PR !== "true") {
    writeOutputs({ allowed: "true", reason: "not-pr" });
    console.log("Комментарий не к PR — бюджет /oc не применяется.");
    return;
  }
  const commentId = env.COMMENT_ID;
  const runId = env.RUN_ID;
  const runAttempt = env.RUN_ATTEMPT;
  let headSha = env.HEAD_SHA ?? "unknown";
  let limit = 3;
  try {
    limit = Number(env.OC_BUDGET_LIMIT ?? "3");
    if (!Number.isInteger(limit) || limit <= 0) {
      throw new Error(`Некорректный OC_BUDGET_LIMIT: ${env.OC_BUDGET_LIMIT}`);
    }
    const data = await fetchPrData(env.PR_NUMBER);
    headSha = data.headRefOid ?? headSha;
    const runUrl = env.RUN_URL ?? "";
    const decision = decideBudget({
      comments: data.comments,
      commentId,
      runId,
      runAttempt,
      limit,
    });
    if (!decision.allowed) {
      writeOutputs({
        allowed: "false",
        reason: decision.reason,
        used: String(decision.used),
      });
      const summary = [
        "## /oc: бюджет команд на PR исчерпан",
        "",
        `Причина: исчерпан лимит команд /oc на этот PR (${decision.used}/${limit} попыток, включая повторные запуски). Модель не вызывалась.`,
        `HEAD SHA: ${headSha}`,
        `Лог запуска: ${runUrl}`,
      ];
      writeSummary(summary);
      console.log(summary.join("\n"));
      if (!hasExceededNotice(data.comments, commentId)) {
        await publishComment(
          env.PR_NUMBER,
          [
            exceededMarkerFor(commentId),
            `⚠️ **Бюджет команд /oc на этот PR исчерпан** (${decision.used}/${limit}).`,
            "",
            "Модель не вызывалась: все попытки вызова по командам `/oc` и `/opencode` на этот Pull Request уже израсходованы.",
            "",
            `- HEAD SHA: \`${headSha}\``,
            `- Лог запуска: ${runUrl}`,
          ].join("\n"),
        );
      }
      return;
    }
    if (decision.reason === "reserve") {
      await publishComment(
        env.PR_NUMBER,
        `${markerFor(commentId, runId, runAttempt)}\nРезерв попытки команды /oc (бюджет до вызова модели, использовано слотов: ${decision.used}/${limit}).`,
      );
    }
    writeOutputs({
      allowed: "true",
      reason: decision.reason,
      used: String(decision.used),
    });
    console.log(
      `Бюджет /oc: ${decision.reason}, использовано ${decision.used}/${limit}.`,
    );
  } catch (err) {
    // Fail-closed: ошибка чтения/резервирования запрещает вызов модели.
    writeOutputs({ allowed: "false", reason: "budget-error" });
    writeSummary([
      "## /oc: не удалось проверить бюджет",
      "",
      `Причина: ошибка чтения или резервирования бюджета (${err.message}). Модель не вызывалась.`,
      `HEAD SHA: ${headSha}`,
      `Лог запуска: ${env.RUN_URL ?? ""}`,
    ]);
    console.error(
      `::error::Ошибка проверки бюджета /oc, вызов модели запрещён: ${err.message}`,
    );
    process.exit(1);
  }
}

const invokedAsScript =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedAsScript) {
  await main();
}
