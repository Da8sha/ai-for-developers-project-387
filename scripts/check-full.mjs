// Единая команда проверки проекта: последовательные этапы, fail-fast.
// Готовность backend для HTTP/E2E гарантируют сами инструменты:
// vitest ждёт событие listening, Playwright опрашивает /health у webServer.
import { spawnSync } from "node:child_process";

const stages = [
  [
    "Генерация OpenAPI/SDK и проверка отсутствия diff",
    "npm run generate:check",
  ],
  ["Lint (eslint)", "npm run lint"],
  ["Lint (prettier)", "npx prettier --check ."],
  ["Typecheck (frontend)", "npm run typecheck"],
  ["Typecheck (server)", "npx tsc --noEmit -p tsconfig.server.json"],
  ["Unit-тесты", "npx vitest run src scripts"],
  ["Серверные HTTP-тесты", "npx vitest run server/app.test.ts"],
  ["Сборка (dist для backend)", "npm run build"],
  ["Playwright E2E с реальным backend", "npm run test:e2e"],
];

for (const [name, command] of stages) {
  console.log(`\n=== Этап: ${name} ===\n$ ${command}`);
  const result = spawnSync(command, {
    shell: true,
    stdio: "inherit",
    env: process.env,
  });
  if (result.error) {
    console.error(
      `Этап «${name}» не удалось запустить: ${result.error.message}`,
    );
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(
      `\nПроверка провалена на этапе: ${name} (exit ${result.status})`,
    );
    process.exit(result.status ?? 1);
  }
}

console.log("\n=== Все проверки пройдены ===");
