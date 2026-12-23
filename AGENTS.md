# AGENTS.md — ai-for-developers-project-387

## Stack & layout

- Vite 6 + TypeScript 5.9 + vanilla JS frontend. No backend — `src/api.ts` fetches `/api/*` (proxied to `localhost:3000` in `vite.config.ts`) via generated SDK.
- Entrypoints: `index.html` → `src/main.ts` → `src/api.ts`, `src/types.ts`, `src/mockData.ts`. `src/style.css` only styles.
- API contract: `tsp/main.tsp` (TypeSpec) → `tsp-output/openapi/openapi.yaml` (OpenAPI 3) → `src/sdk/**` (client SDK).
- Build: `tsc --noEmit && vite build` → `dist/`. Preview on `4173` (`host: 127.0.0.1`, `strictPort`).

## Generated files — do not edit manually

- `tsp-output/` — OpenAPI YAML generated from `tsp/main.tsp` by `npm run typespec:compile`.
- `src/sdk/` — TypeScript SDK generated from `tsp-output/openapi/openapi.yaml` by `npm run codegen:sdk` (`@hey-api/openapi-ts`). Config in `openapi-ts.config.ts`.

Regenerate everything with one command:

```bash
npm run generate          # = clean:generated + typespec:compile + codegen:sdk + prettier --write tsp-output src/sdk
# or
mise run generate
```

Check that generated files are up-to-date (CI does this):

```bash
npm run generate:check    # generate + git diff --exit-code
mise run generate:check
```

Never edit `src/sdk/**` or `tsp-output/**` by hand — change `tsp/main.tsp` and re-run `generate`.

## Commands (verified)

- `mise install` — installs `node@26`, `hk@latest`, `actionlint`, `vp`, `zizmor` (see `mise.toml`).
- `mise run dev` / `npm run dev` — Vite dev on `5173`.
- `npm run typecheck` — `tsc --noEmit` only.
- `npm run lint` / `npm run lint:fix` — ESLint flat config (`eslint.config.js`). Run `npx eslint . --fix` directly if needed.
- `npm run build` — typecheck + build.
- `npm run smoke` / `mise run smoke` — build + `node scripts/smoke-test.mjs` (checks `200 OK`). `smoke:preview` skips build, needs `dist/`.
- `npm run test` — `vitest run` (все unit-тесты); `npm run test:watch` — vitest в watch-режиме. Для только фронтовых unit работает также `vitest run src` (этап в `check:full`); серверный HTTP-тест — `vitest run server/app.test.ts`.
- `npm run test:e2e` — Playwright E2E; сам поднимает backend (`tsx server/index.ts` на `E2E_PORT`, дефолт 3100, ждёт `/health`), но backend раздаёт собранный `dist/` — запускать только после свежего `npm run build`.
- `npm run check` — `lint && typecheck && test` (быстрый набор без E2E и генерации; не путать с `check:full`).
- `npm run server` / `npm run server:dev` — запуск backend (`tsx server/index.ts` / `tsx watch`), `npm run dev:all` — backend + Vite dev параллельно (`concurrently`).
- `mise run lint` — `eslint . && prettier --check .` (same as npm lint + format check).
- `mise run check` — all fast checks via `hk check` (`actionlint` + `eslint` + `prettier` + `tsc`). Use `mise exec -- hk check` if mise not activated.
- `mise run check:full` — единая команда `npm run check:full` (см. ниже); **не** путать с быстрым `mise run check` (только hk: actionlint + eslint + prettier + tsc).
- `mise run check:fix` — autofix via `hk fix` (`eslint --fix` + `prettier --write`).
- `hk check` / `hk fix` — pre-commit hooks directly. Without `mise` activation use `mise exec -- hk <cmd>`.
- `npm run check:full` / `mise run check:full` — **единая полная проверка** (`scripts/check-full.mjs`, этапы подряд, fail-fast): генерация + проверка diff (`generate:check`) → lint (eslint + prettier) → typecheck (frontend + server `tsconfig.server.json`) → unit (`vitest run src`) → серверные HTTP-тесты (`vitest run server/app.test.ts`) → `build` → Playwright E2E с реальным backend. Backend для E2E поднимает сам Playwright (`webServer` в `playwright.config.ts`: `tsx server/index.ts` на `E2E_PORT`, дефолт 3100), ждёт `/health` до старта тестов и останавливает сервер после; backend раздаёт собранный `dist/`, поэтому E2E идут только после этапа сборки. Не запускайте `test:e2e` без свежего `dist/`.

## hk / lint quirks — do not re-introduce

- `hk` is **mise-only** — not on PATH without activation. `hk --version` fails with `CommandNotFoundException` unless `mise activate` is sourced. Fallback: `mise exec -- hk --version`.
  - PowerShell activation (one-time): `Add-Content $PROFILE 'Invoke-Expression (&mise activate pwsh | Out-String)'` + `$env:MISE_PWSH_CHPWD_WARNING=0` before activation on PS 5.1 to silence `chpwd` warning. New shell required after adding.
- `eslint`/`prettier`/`tsc` in `hk.pkl` are **overridden to `npx`** (`npx eslint {{files}}`, `npx prettier ...`, `npx tsc --noEmit ...`) because they are installed via `npm` (`devDependencies`), not via `mise` (`npm:eslint` etc.). Changing to bare `eslint`/`tsc` breaks `hk check` (`command not found`).
- `typescript 5.9.3` is intentional downgrade from `7.0.2`. `typescript-eslint@8` throws `does not support TS 7.0` — see `typescript-eslint#10940` and the MS blog side-by-side note. Do not bump to `7.x` until `typescript-eslint` supports it; install eslint deps with `--legacy-peer-deps` if needed.
- `hk.pkl` **`vp_*` and `zizmor` steps are disabled** (commented). `vp` (`vp_check`/`vp_fmt`/`vp_lint`) needs `tsrs-lint` (Rust) and conflicts with `prettier` (different formatting, no config → `No config found, using defaults`). `zizmor` fails on `.github/workflows/hexlet-check.yml` (unpinned actions, `artipacked`/`excessive-permissions`) which must not be edited. Keep them commented unless a `vp` config is added.
- `eslint.config.js` uses flat config: `recommended` enabled, `strict`/`stylistic` commented out for `strict` opt-in. `import/order` + `unused-imports` are enforced; `prettier` duplication via `eslint-config-prettier`.

## CI / constraints

- `.github/workflows/hexlet-check.yml` is Hexlet auto-grade — **do not delete, rename, or edit** (header says so). Runs `hexlet/project-action@release` on every `push` (`**` branches/tags). Requires `HEXLET_ID` secret.
- Do not pin actions in `hexlet-check.yml` to fix `zizmor` — it is intentionally unpinned.
- `.github/workflows/opencode.yml` — ручной агент OpenCode по командам `/oc` / `/opencode` в комментариях (`issue_comment`, `pull_request_review_comment`, только OWNER/MEMBER/COLLABORATOR, не боты и не fork-PR). CLI `@opencode/cli@2.5.1`, модель `opencode/deepseek-v4.1-flash`. Скиллы `to-spec`/`to-tickets`/`implement-spec` завендорены в `.agents/skills/` и попадают на runner через checkout (глобальный `~/.agents/skills` не нужен); `to-tickets`/`implement-spec` имеют `disable-model-invocation: true` — загружаются только по явному запросу/skill ID. Секреты: `OPENCODE_API_KEY`, `AGENT_GITHUB_TOKEN` (push отдельной ветки + создание PR; в `main` напрямую не коммитить, PR не мержить); комментарии/Issues — встроенный `GITHUB_TOKEN`. Отключить: Actions → `opencode` → Disable workflow. Детали для людей — раздел «GitHub Actions агент (OpenCode)» в `README.md`.
- `.github/workflows/opencode-triage.yml` — автотриаж новых Issues (`issues: [opened]`, только OWNER/MEMBER/COLLABORATOR, не боты, пропуск при `ready-for-agent`/`ready-for-human`/`wontfix`): только `contents: read` + `issues: write`, без `AGENT_GITHUB_TOKEN`; агент ставит `needs-triage`/`needs-info` и один комментарий с маркером `<!-- opencode-autotriage -->` (идемпотентность), `ready-*` только предлагает. Код/PR/закрытие запрещены промптом. Детали — раздел «Автоматический триаж Issues» в `README.md`.
- `.github/workflows/opencode-review.yml` — независимое авторевью PR (`pull_request` opened/synchronize/reopened; пропуск draft, fork, ботов и `[skip-review]`): только `contents: read` + `pull-requests: write`, без `AGENT_GITHUB_TOKEN`; проверяет diff по `REVIEW.md`, сам гоняет lint/typecheck/релевантные тесты, публикует один комментарий с маркером `<!-- opencode-autoreview -->`; код/PR/статус/merge запрещены промптом. `timeout-minutes: 20`, вызов модели под `timeout 15m`, `concurrency cancel-in-progress: true` по номеру PR. Детали — раздел «Автоматическое ревью Pull Request» в `README.md`.
- `.github/workflows/monitoring.yml` — агентный мониторинг приложения (spec #40, задачи Т0–Т7): три job `analyze` (`contents: read`, `issues: read`; сборка/smoke как данные отчёта, внешняя проверка `APP_URL`, secret-guard, агент OpenCode `@opencode/cli@2.5.1` возвращает решение через stdout маркером `<!-- monitoring-decision -->`, поиск только read-only инструментом `tools.monitoring.search` с доверенным журналом вне workspace) → `execute` (`contents: read`, `issues: write`; валидация решения целиком + повторная проверка дублей по fingerprint, записи только по валидному решению) → `report` (финальный gate по трём независимым статусам `app_status`/`agent_status`/`execute_status`). Cron `0 6 * * *`, `workflow_dispatch` с `demo_unreachable` (проба на `http://127.0.0.1:9`, отдельное пространство fingerprint, Issue с префиксом `[monitoring-demo]`), `concurrency: monitoring, cancel-in-progress: false`; тайм-ауты 20/5/2 мин (агент ≤15); артефакты `monitoring-<run_id>`/`monitoring-execute-<run_id>` — `retention-days: 30`. Агент записью в Issues не обладает, `APP_URL`/секреты в отчёты/Issues/артефакты не попадают (маскировка + secret-guard до публикации); старые Issues #31–33 не изменяются (по прежнему коду значение `APP_URL` могло там раскрыться — только факт, без значения). Демо Т6: запуск 51307219515 создал #50/#51, повтор 51307598215 нашёл обе (`existing_issue`), дубликатов нет. Детали и ссылки — раздел «Автоматический мониторинг» в `README.md`.
- `dist/` is build output (checked in); `tsp/dist/` is ignored by ESLint.

## Conventions

- Node 26 required (see `mise.toml` and `README` without-mise variant).
- `mise.toml` tasks mirror npm scripts (`dev`, `build`, `preview`, `typecheck`, `smoke`, `smoke:preview`). Prefer `mise run <task>` when mise is active.
- Commits: Conventional Commits (`feat`/`fix`/`docs`/`chore`/…​), scope опционален. Русский в `subject` разрешён (см. `commitlint.config.js` — `subject-case` отключён). Проверка — `.github/workflows/commitlint.yml` (вариант А, только CI). Релизы — `.github/workflows/release-please.yml` (`release-type: node`) на `push` в `main`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues in `Da8sha/ai-for-developers-project-387` (this repo; do not file into the first project's repo 386). See `docs/agents/issue-tracker.md`. The original specification (#13) and wayfinder map (#4) of the first project remain in 386 and are linked as historical references from `GLOSSARY.md`, `docs/traceability.md` and `docs/adr/`.

### Triage labels

Default triage label vocabulary (five canonical roles). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context domain docs (`GLOSSARY.md` + `docs/adr/`). See `docs/agents/domain.md`.
