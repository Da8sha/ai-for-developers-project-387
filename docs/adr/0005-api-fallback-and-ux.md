# ADR-0005: Ошибки API без локального фолбэка, фильтр inactive, таймзона гостя, пагинация, бронирования владельца, FAQ

- Статус: Принято; пункт B пересмотрен 2026-12-18 (см. ниже)
- Дата: 2026-12-14, пересмотр B: 2026-12-18

## Решение

- **B (пересмотрено)** Локального фолбэка на моки нет: фронт ходит только через SDK на реальный backend, любая ошибка API пробрасывается как `ApiError` (статус сохраняется, сеть — статус 0, первопричина — в `cause`, ошибка логируется `console.warn`). Каждый запрос ограничен таймаутом 2 с (`REQUEST_TIMEOUT_MS` в `src/api.ts`, гонка в `unwrap`). Первоначальное решение «fallback любой fail → мок» отменено коммитом `4778b67`: молчаливый фолбэк маскировал ошибки 400/409 и расходился с серверным состоянием; `mockData.ts` остался только как тестовая фикстура доменных правил (генерация слотов), в рантайме не используется, кроме `slugify`.
- **C** Гость видит только `active`, владелец — все.
- **D** `select#timezone` 7 IANA, гость видит только свою зону, перезапрос при change.
- **E** Пагинация 24 клиентская: `api` отдаёт до 500, `main` показывает по 24, кнопка «Показать ещё 24».
- **F** `OwnerBookings` список/отмена без email: `hasOverlap` по `ownerId`, отмена меняет `status cancelled`.
- **G** Блоки `#benefits` и `#faq` статика.

## Связи

- Исходная спецификация первого проекта (386) [#13](https://github.com/Da8sha/ai-for-developers-project-386/issues/13) (§2, §5, §7), исходная карта проекта (386) [#4](https://github.com/Da8sha/ai-for-developers-project-386/issues/4); тикеты B–G первого проекта — [#5](https://github.com/Da8sha/ai-for-developers-project-386/issues/5), [#6](https://github.com/Da8sha/ai-for-developers-project-386/issues/6), [#7](https://github.com/Da8sha/ai-for-developers-project-386/issues/7), [#8](https://github.com/Da8sha/ai-for-developers-project-386/issues/8), [#9](https://github.com/Da8sha/ai-for-developers-project-386/issues/9), [#10](https://github.com/Da8sha/ai-for-developers-project-386/issues/10), см. [`../traceability.md`](../traceability.md)
