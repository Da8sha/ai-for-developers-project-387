# Changelog

## [1.1.0](https://github.com/Da8sha/ai-for-developers-project-386/compare/v1.0.0...v1.1.0) (2026-12-18)


### Features

* **mobile:** сворачивать слоты при выборе времени и убрать innerHTML с данными ([71bd0d5](https://github.com/Da8sha/ai-for-developers-project-386/commit/71bd0d5736276413865b2557045e1b98f134fcb0))
* сворачивание слотов на всех вьюпортах и XSS-тесты имени/email гостя ([7035703](https://github.com/Da8sha/ai-for-developers-project-386/commit/70357037786aeb7a7ec18acfd31d00c1ba18d6f8))


### Bug Fixes

* **frontend:** убрать технический JSON из подтверждения бронирования (§5.2) ([7e0103b](https://github.com/Da8sha/ai-for-developers-project-386/commit/7e0103b2d42fd5659bef3e854b6b0f61be578d3b))

## 1.0.0 (2026-12-18)


### Features

* **api:** fallback любой fail -&gt; мок ([#5](https://github.com/Da8sha/ai-for-developers-project-386/issues/5)) ([2d74bbf](https://github.com/Da8sha/ai-for-developers-project-386/commit/2d74bbf018bcaef5c07fbd8602ed714ea48eb3e1))
* **api:** фильтр inactive для гостя ([#6](https://github.com/Da8sha/ai-for-developers-project-386/issues/6)) ([6a0e435](https://github.com/Da8sha/ai-for-developers-project-386/commit/6a0e43506f13f7ac434bcf560570290f9a83c3f9))
* **check:** единая команда проверки с E2E на реальном backend ([63b5e2f](https://github.com/Da8sha/ai-for-developers-project-386/commit/63b5e2fe348f6f5b28c69642baa6f427390825db))
* **contract:** публичный каталог и ошибки 400/404/409 в TypeSpec ([cc29749](https://github.com/Da8sha/ai-for-developers-project-386/commit/cc2974958f56947186acf4d259cd3a08e342b0c7))
* **docker:** добавить сборку образа приложения на одном порту 3000 ([0dadf51](https://github.com/Da8sha/ai-for-developers-project-386/commit/0dadf514b12951ffb55cdabdd045723caeea5e6b))
* **frontend:** публичный каталог и бронирование через SDK без локального фолбэка ([4778b67](https://github.com/Da8sha/ai-for-developers-project-386/commit/4778b6751577042121c2e9a9dc5f2cf15fbdc56e))
* **mcp:** добавить MCP-сервер Render (remote + local) ([420b73a](https://github.com/Da8sha/ai-for-developers-project-386/commit/420b73a3196807c688ed6dbf85446413d3893c0d))
* **owner:** список и отмена бронирований ([#9](https://github.com/Da8sha/ai-for-developers-project-386/issues/9)) ([9095bfb](https://github.com/Da8sha/ai-for-developers-project-386/commit/9095bfb198e80523d6a8e85efd2609fdb73f00b3))
* **port:** единый источник порта PORT ([399ace1](https://github.com/Da8sha/ai-for-developers-project-386/commit/399ace151d3be555d4c6334d66407295755c0428))
* **render:** добавлен render.yaml ([884be8b](https://github.com/Da8sha/ai-for-developers-project-386/commit/884be8bb0db263fbe1da9cb80b852fe61aab9c1f))
* **sdk:** генерация SDK из tsp + api через SDK ([4e80388](https://github.com/Da8sha/ai-for-developers-project-386/commit/4e8038883d26cbf704c89091ff3766ca6ecc0bb7))
* **server:** реализовать бекенд на Express по контракту TypeSpec ([5fdd71e](https://github.com/Da8sha/ai-for-developers-project-386/commit/5fdd71e923688006e8d644b96f465d0d3967d0d6))
* **ui:** FAQ и преимущества ([#10](https://github.com/Da8sha/ai-for-developers-project-386/issues/10)) ([5f3972b](https://github.com/Da8sha/ai-for-developers-project-386/commit/5f3972b58bb408500b26fd7a5a2f1462e2e6de12))
* **ui:** пагинация слотов по 24 ([#8](https://github.com/Da8sha/ai-for-developers-project-386/issues/8)) ([4174b2d](https://github.com/Da8sha/ai-for-developers-project-386/commit/4174b2d073302bc688b456c8e1a9c5540501f19a))
* **ui:** селект таймзоны гостя ([#7](https://github.com/Da8sha/ai-for-developers-project-386/issues/7)) ([3301c08](https://github.com/Da8sha/ai-for-developers-project-386/commit/3301c08c6b96d55f68790e82b9fb8b3fb4b1c238))
* проверка конфликта бронирования на стороне сервера (п.1.4) ([7e90a9c](https://github.com/Da8sha/ai-for-developers-project-386/commit/7e90a9ca98c45763983929abad2f9502306827cb))
* формализовать GET /health сквозным тикетом TypeSpec-SDK-frontend ([743ced2](https://github.com/Da8sha/ai-for-developers-project-386/commit/743ced2310082d6ad1476317620b88b73a8393e5))


### Bug Fixes

* **api:** таймаут 2с и cause у ApiError, убрать as never, синхронизировать ADR-0005-B ([6db1f66](https://github.com/Da8sha/ai-for-developers-project-386/commit/6db1f66da4a174cbafd41732b0d62a279e743fb6))
* **generate:** форматирование в generate и чистка выходных директорий ([556f703](https://github.com/Da8sha/ai-for-developers-project-386/commit/556f703dd6bcce87ad33ec54e9f8363aa44e01f8))
