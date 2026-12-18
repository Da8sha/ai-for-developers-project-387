#!/usr/bin/env node
// Простой дымовой тест: проверяет что собранное приложение поднимается и отвечает 200
// Запуск: node scripts/smoke-test.mjs
// Требует что dist/ уже собран (npm run build делает это в npm run smoke)

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const PREVIEW_PORT = Number(process.env.PORT ?? 4173);
const PREVIEW_HOST = "127.0.0.1";
const URL = `http://${PREVIEW_HOST}:${PREVIEW_PORT}/`;
const TIMEOUT_MS = 15000;
const POLL_INTERVAL_MS = 300;

function log(msg) {
  console.log(`[smoke] ${msg}`);
}

function fail(msg) {
  console.error(`[smoke] FAILED: ${msg}`);
  process.exit(1);
}

// 1. Проверяем что dist есть
if (!existsSync("dist/index.html")) {
  fail("dist/index.html не найден. Сначала запусти npm run build");
}
log("dist/index.html найден — ок");

// 2. Запускаем vite preview
log(`запускаю vite preview на ${URL} ...`);
const isWin = process.platform === "win32";
const child = isWin
  ? spawn(
      `npx vite preview --port ${PREVIEW_PORT} --host ${PREVIEW_HOST} --strictPort`,
      {
        stdio: ["ignore", "pipe", "pipe"],
        shell: true,
      },
    )
  : spawn(
      "npx",
      [
        "vite",
        "preview",
        "--port",
        String(PREVIEW_PORT),
        "--host",
        PREVIEW_HOST,
        "--strictPort",
      ],
      {
        stdio: ["ignore", "pipe", "pipe"],
        shell: false,
      },
    );

let stdout = "";
let stderr = "";
child.stdout.on("data", (d) => {
  stdout += d.toString();
});
child.stderr.on("data", (d) => {
  stderr += d.toString();
});

let killed = false;
function killChild() {
  if (killed) return;
  killed = true;
  log("останавливаю preview...");
  // Windows: shell:true + spawn требует убить дерево
  if (isWin) {
    spawn(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore", shell: true });
  } else {
    child.kill("SIGTERM");
  }
  // на всякий случай через 2 сек SIGKILL
  setTimeout(() => {
    try {
      child.kill("SIGKILL");
    } catch {
      /* ignore */
    }
  }, 2000);
}

process.on("SIGINT", () => {
  killChild();
  process.exit(1);
});
process.on("SIGTERM", () => {
  killChild();
  process.exit(1);
});
child.on("error", (err) =>
  fail(`не удалось запустить preview: ${err.message}`),
);

// 3. Ждем когда сервер ответит 200
let lastError = "";
const start = Date.now();

async function tryFetch() {
  try {
    const res = await fetch(URL);
    return res;
  } catch (e) {
    lastError = e.message;
    return null;
  }
}

let response = null;
while (Date.now() - start < TIMEOUT_MS) {
  // если процесс упал раньше чем ответил
  if (child.exitCode !== null) {
    killChild();
    fail(
      `preview упал до ответа. exitCode=${child.exitCode}\nstdout:\n${stdout}\nstderr:\n${stderr}`,
    );
  }

  response = await tryFetch();
  if (response) break;
  await sleep(POLL_INTERVAL_MS);
}

if (!response) {
  killChild();
  fail(
    `не дождался ответа от ${URL} за ${TIMEOUT_MS}мс. Последняя ошибка: ${lastError}\nstdout:\n${stdout}\nstderr:\n${stderr}`,
  );
}

log(`получен ответ: ${response.status} ${response.statusText}`);

// 4. Проверяем только 200
if (response.status !== 200) {
  const body = await response.text().catch(() => "");
  killChild();
  fail(
    `ожидался статус 200, пришел ${response.status}. Тело (первые 500 символов):\n${body.slice(0, 500)}`,
  );
}

log(`200 OK — приложение отвечает на ${URL}`);

killChild();

// даем процессу завершиться и выходим успешно
await sleep(500);
console.log("[smoke] PASSED: приложение поднялось и ответило 200");
process.exit(0);
