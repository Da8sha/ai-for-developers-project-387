# ADR-0004: Проверка овербукинга по ownerId в момент подтверждения, конвертация таймзон

- Статус: Принято
- Дата: 2026-12-14

## Контекст

Два гостя могут видеть один и тот же свободный слот. Шаг 15 мин + длительность → слоты перекрываются (напр. 60 мин в 09:00 перекрывает 09:15). Гостю слоты всегда видны в его часовом поясе.

## Решение

- Проверка овербукинга в `POST /public/bookings` (момент подтверждения), по `ownerId`: новое `[start, end)` пересекается с любым `confirmed` бронированием владельца `newStart < bookedEnd && newEnd > bookedStart` → `409`. Кто первый нажал — бронирует.
- `GET availability` исключает перекрывающиеся слоты (`hasOverlap` по ownerId), возвращает до 500 слотов (фронтенд показывает по 24 на страницу, см. [ADR-0005-E](0005-api-fallback-and-ux.md)).
- Валидация слота: `start ∈ generateTimeSlots(duration)` (окно, 09-18 MSK, сетка 15, не выходные) иначе `400`.
- Конвертация: хранение `UTC ISO`, генерация в `Europe/Moscow`, отображение `formatSlot(slot, guestTimezone)` через `Intl timeZone`.
- Хранилище `bookings` в `mockData.ts` + `localStorage`.

## Последствия

- `src/mockData.ts` — `bookings`, `hasOverlap`, `addBooking`.
- `src/api.ts` — `fetchAvailability` фильтрация, `createBooking` двойная проверка.

## Связи

- Исходная спецификация первого проекта (386) [#13](https://github.com/Da8sha/ai-for-developers-project-386/issues/13) (§5 пересечения, §7), исходная карта проекта (386) [#4](https://github.com/Da8sha/ai-for-developers-project-386/issues/4); тикет первого проекта — [#12](https://github.com/Da8sha/ai-for-developers-project-386/issues/12) (частичное наложение), проверка — `server/app.test.ts`, `src/mockData.test.ts`, см. [`../traceability.md`](../traceability.md)
