# ADR-0001: Эволюция главной страницы без роутера

- Статус: Принято
- Дата: 2026-12-13
- Контекст: `index.html` + `src/main.ts` + `tsp/main.tsp` + `docs/agents/domain.md` (GLOSSARY.md)

## Контекст

`index.html` уже является главной страницей и покрывает сценарии 3–4 из `README.md` (гость выбирает `EventType` → `TimeSlot` → `Booking`).
Сценарии владельца (1, 2, 5) в UI отсутствуют, но контракт `tsp/main.tsp` уже разделяет `Public*` и `Owner*` API.
Требовалось определить, что такое «новая главная» без поломки `smoke` (`200 OK` на `4173`) и `hk check` (`tsc` + `eslint` + `prettier`), в стеке Vite 6 + TS 5.9 + vanilla JS (без фреймворков, `AGENTS.md`).

Альтернативы:

- A) Замена `index.html` на чистый лендинг, бронирование уезжает на `/book/:slug`
- B) Эволюция `index.html` — надстройка hero/инфо-блоков поверх существующего флоу, якорная навигация
- C) Введение клиентского роутера (hash/history) под `/` и `/owner`

## Решение

Выбрано **B — эволюция**.

- Главная = одна страница без роутера (якоря `#how-it-works`, `#event-types-section`), соответствует `AGENTS.md`.
- Состав v1: `Hero` (h1 + subtitle + 2 CTA) + `Как это работает` (3 статических шага из `README.md`) + `Типы встреч` (существующий) + `Доступное время` + `Бронирование` + `Footer`.
- CTA: `Выбрать время` → `scrollIntoView` к `#event-types-section`; `Я — владелец` → toast «Раздел владельца в разработке» + скролл fallback (т.к. `Owner*` требует `Authorization`, бекенда нет).
- Стили: расширение `src/style.css` в текущей системе (`--primary`, `--radius`, `960px`, `@media 720px`), +~60 строк (`.hero-actions`, `.steps`, `.toast`), без переписывания.
- Дифф v1: только `index.html`, `src/style.css`, `src/main.ts` (до 10 строк JS); `tsp/main.tsp`, `api.ts`, `types.ts` не трогаем.
- DoD: `npm run build` + `smoke:preview 200 OK` + `mise run check` зелёный + обе CTA работают.

Отклонено:

- A — ломает рабочий флоу и Hexlet-проверки.
- C — оверхед до появления реального API/авторизации.

## Последствия

- Положительные: минимальный риск, сохраняется `smoke`, консистентный дизайн, оба актора (Гость + Владелец) покрыты на уровне навигации; словарь в `GLOSSARY.md` (Main Page, EventType, Booking и т.д.) остаётся согласованным.
- Отрицательные/долг: `Owner` остаётся заглушкой; при появлении бекенда потребуется ADR-0002 про роутинг/авторизацию.
- Out-of-scope v1 (следующие ADR): FAQ, преимущества, `/owner` дашборд, реальный `fetch /api/*`, i18n, тёмная тема.

## Связи

- `GLOSSARY.md`: Main Page, EventType, TimeSlot, Booking, Attendee, Owner, Public/Owner API
- `tsp/main.tsp`: `PublicEventTypes.getAvailability`, `PublicBookings.create`
- `src/mockData.ts`: `generateTimeSlots(durationMinutes)` — 10:00–17:00, пн–пт, лимит 24
- GitHub (первый проект, 386): исходная карта проекта [#4](https://github.com/Da8sha/ai-for-developers-project-386/issues/4), исходная спецификация [#13](https://github.com/Da8sha/ai-for-developers-project-386/issues/13); см. [`../traceability.md`](../traceability.md)
