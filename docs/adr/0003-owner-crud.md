# ADR-0003: CRUD типов событий только для владельца, вход по «Я — владелец»

- Статус: Принято
- Дата: 2026-12-14
- Контекст: `GLOSSARY.md`, `tsp/main.tsp`, `src/mockData.ts`, `src/api.ts`

## Контекст

Требовался CRUD Типа события (поля `title`, `description`, `durationMinutes`, `slug` автоген редактируемый) доступный только владельцу. Вход — по существующей кнопке «Я — владелец» на главном экране, без новой кнопки «Админка».

## Решение

- `slug` генерируется `slugify(title)` при вводе названия, поле `slug` остается редактируемым (`slugManuallyEdited` флаг), валидация `^[a-z0-9-]{1,64}$` уникальность.
- `status` всегда `active`, переключатель не нужен.
- `Authorization` — заглушка `localStorage owner_token = mock-owner`, проверка `assertOwner()` в `src/api.ts` для Owner-методов.
- UI: секция `#owner-section` скрыта по умолчанию, открывается по «Я — владелец» (тоггл, текст меняется на «Выйти из владельца»), CRUD контролы только внутри неё. Гость без флага не видит секцию.
- Хранилище: мутабельный `eventTypes` + `localStorage` персистенс, функции `create/update/delete` с валидацией `title 1..100, duration 5..480`.

## Последствия

- `index.html` — новая секция `#owner-section` с формой и списком.
- `src/mockData.ts` — стор + slugify + CRUD.
- `src/api.ts` — Owner API с assertOwner.
- `src/main.ts` — логика тоггла, формы, списка.

## Связи

- Исходная спецификация первого проекта (386) [#13](https://github.com/Da8sha/ai-for-developers-project-386/issues/13) (§2, §4 Owner API, §7), исходная карта проекта (386) [#4](https://github.com/Da8sha/ai-for-developers-project-386/issues/4); тикеты первого проекта — [#9](https://github.com/Da8sha/ai-for-developers-project-386/issues/9), см. [`../traceability.md`](../traceability.md)
