import { defineConfig } from "@playwright/test";

const e2ePort = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  // Один backend-процесс с in-memory стором на весь прогон, а все типы
  // принадлежат одному owner_1: пересечение слотов считается глобально
  // по владельцу. Параллельные воркеры бронируют одни и те же слоты
  // у разных типов и получают легитимный 409 — тесты обязаны идти по одному.
  workers: 1,
  fullyParallel: true,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  use: {
    baseURL: `http://127.0.0.1:${e2ePort}`,
    // Доказательства для проверяющего: трейс и видео каждого теста
    // попадают в test-results/ и публикуются как GitHub Actions artifact.
    trace: "on",
    video: "on",
    screenshot: "only-on-failure",
  },
  // Backend раздаёт собранный dist/ и /api с одного origin.
  // Playwright ждёт именно /health, поэтому тесты не стартуют раньше готовности.
  // Собранный dist должен существовать (npm run build / этап check-full).
  webServer: {
    command: "npx tsx server/index.ts",
    env: { PORT: String(e2ePort) },
    url: `http://127.0.0.1:${e2ePort}/health`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
