# Changelog

## 1.0.0 (2026-12-23)


### Features

* **ci:** OpenCode GitHub Actions по командам /oc и /opencode ([ee1bc27](https://github.com/Da8sha/ai-for-developers-project-387/commit/ee1bc27922b5f59920bfbf246be8c9b864458f0e))
* **ci:** автотриаж новых Issues агентом OpenCode ([#11](https://github.com/Da8sha/ai-for-developers-project-387/issues/11)) ([f09eeb9](https://github.com/Da8sha/ai-for-developers-project-387/commit/f09eeb97cd2359aed2a483e401e15b708cd34ef2))
* **ci:** бюджет команд /oc на PR (лимит 3, fail-closed) ([#56](https://github.com/Da8sha/ai-for-developers-project-387/issues/56)) ([039e172](https://github.com/Da8sha/ai-for-developers-project-387/commit/039e172755b31e016188f0011e828f84eb82fdaa))
* **ci:** бюджет команд /oc на PR с fail-closed резервом ([#56](https://github.com/Da8sha/ai-for-developers-project-387/issues/56)) ([86d1422](https://github.com/Da8sha/ai-for-developers-project-387/commit/86d1422c57c8837e2b2d8d63cac03cf89b4669b1))
* **ci:** вызывать агента мониторинга при ручном запуске без проблем ([40286d2](https://github.com/Da8sha/ai-for-developers-project-387/commit/40286d29f6e392e746c2b30711bb31dbc6e864bc))
* **ci:** вызывать агента мониторинга при ручном запуске без проблем ([2f33b66](https://github.com/Da8sha/ai-for-developers-project-387/commit/2f33b665bf12bd2ef42bcc11ded74ce8b13fed3a))
* **ci:** лимит вызовов модели авторевью — 3 на PR, резерв до запуска ([6c92020](https://github.com/Da8sha/ai-for-developers-project-387/commit/6c9202051d558958bf3d316bbdd01af28cc4ffe0))
* **ci:** независимое авторевью Pull Request ([#25](https://github.com/Da8sha/ai-for-developers-project-387/issues/25)) ([ef4260b](https://github.com/Da8sha/ai-for-developers-project-387/commit/ef4260b09558de040f90cdfde90c8019e36fb5e4))
* **ci:** фильтр доверенных авторов в автотриаже ([#22](https://github.com/Da8sha/ai-for-developers-project-387/issues/22)) ([77fa541](https://github.com/Da8sha/ai-for-developers-project-387/commit/77fa54186d9ba5d69547bc7d5e546132c75a1405))
* implement agent-driven application monitoring ([4ba7578](https://github.com/Da8sha/ai-for-developers-project-387/commit/4ba7578cf2dc7116c5c7d5a7c950de5409d4fda1))
* **monitoring:** add decision executor with duplicate recheck ([#44](https://github.com/Da8sha/ai-for-developers-project-387/issues/44)) ([f3a711d](https://github.com/Da8sha/ai-for-developers-project-387/commit/f3a711ddc54ff3ab02e7c8dc63eb9201781d31cf))
* **monitoring:** add deterministic agent-decision validator ([#43](https://github.com/Da8sha/ai-for-developers-project-387/issues/43)) ([68048e7](https://github.com/Da8sha/ai-for-developers-project-387/commit/68048e75aaecae941f6f59bd83ddf61714c1dbfe))
* **monitoring:** agent self-search via V2 plugin with trusted journal ([#45](https://github.com/Da8sha/ai-for-developers-project-387/issues/45)) ([5fb9264](https://github.com/Da8sha/ai-for-developers-project-387/commit/5fb92644c502b68b1ef64e0f50489f28a1d199e8))
* **monitoring:** mask APP_URL in report and add checked_sha fingerprints ([#42](https://github.com/Da8sha/ai-for-developers-project-387/issues/42)) ([1bc8a18](https://github.com/Da8sha/ai-for-developers-project-387/commit/1bc8a18bc1b3fb3fc22cf1b816d5e82044cde81f))
* **monitoring:** split workflow into analyze/execute/report jobs ([#45](https://github.com/Da8sha/ai-for-developers-project-387/issues/45)) ([414de28](https://github.com/Da8sha/ai-for-developers-project-387/commit/414de285f3cc1a9214a33eb9632f2aec559ac66a))
* **monitoring:** testable secret-guard and marker anti-spoofing ([#42](https://github.com/Da8sha/ai-for-developers-project-387/issues/42)) ([dc405a5](https://github.com/Da8sha/ai-for-developers-project-387/commit/dc405a5a5b5b47a3b2e28284e3a7b19586422975))
* **slots:** кнопка «К ближайшим слотам» ([c3c6455](https://github.com/Da8sha/ai-for-developers-project-387/commit/c3c6455945d6de1aab23877db1b5ae6677367e3d))
* **slots:** кнопка «К ближайшим слотам» для возврата к первой странице ([c9e4d37](https://github.com/Da8sha/ai-for-developers-project-387/commit/c9e4d37d87def745ce78be2a5bcbc809223737a4))
* **ui:** стрелочная пагинация слотов по 24 и возврат к выбранному слоту ([#6](https://github.com/Da8sha/ai-for-developers-project-387/issues/6)) ([2cdf7f3](https://github.com/Da8sha/ai-for-developers-project-387/commit/2cdf7f3104a6ac57435561d28cfa1cfcbafae6b5))


### Bug Fixes

* **ci:** GH_REPO для шага идемпотентности автотриажа ([#17](https://github.com/Da8sha/ai-for-developers-project-387/issues/17)) ([8554a73](https://github.com/Da8sha/ai-for-developers-project-387/commit/8554a7368ff157b86478b46e119b5728b269f65b))
* **ci:** permissions записи для verify-release-pr в release-please ([281e900](https://github.com/Da8sha/ai-for-developers-project-387/commit/281e900813a76d9204079e9683853557c8057751))
* **ci:** timeout gh, setup-node до бюджета, тест дедупликации отказа ([#56](https://github.com/Da8sha/ai-for-developers-project-387/issues/56)) ([c54b78c](https://github.com/Da8sha/ai-for-developers-project-387/commit/c54b78cc7fee607d2306078ae19b1653a4a36f34))
* **ci:** идемпотентное авторевью PR и запрет edit у ревью-агента ([eb18069](https://github.com/Da8sha/ai-for-developers-project-387/commit/eb18069238fc09209e5f230482ed4e5bdc202c03))
* **ci:** корректный jq-фильтр в Skip already-reviewed HEAD ([a98f683](https://github.com/Da8sha/ai-for-developers-project-387/commit/a98f683a554765863fdb7a25e9591aa554b8af68))
* **ci:** корректный фильтр меток в автотриаже ([#14](https://github.com/Da8sha/ai-for-developers-project-387/issues/14)) ([cbec1c6](https://github.com/Da8sha/ai-for-developers-project-387/commit/cbec1c65d565eb486177ee79d624761ef53246de))
* **ci:** пагинация комментариев REST и гейт Setup Node в бюджете /oc ([#56](https://github.com/Da8sha/ai-for-developers-project-387/issues/56)) ([d58a84e](https://github.com/Da8sha/ai-for-developers-project-387/commit/d58a84e12d03a33725990b5eb8f2ab8a0f671783))
* **ci:** учитывать login github-actions без [bot] в бюджете /oc ([#56](https://github.com/Da8sha/ai-for-developers-project-387/issues/56)) ([4524322](https://github.com/Da8sha/ai-for-developers-project-387/commit/4524322d19b0e995ccd6260e9bc20136e813b6e8))
* **monitoring:** atomic guarded publish, summary from passed copies only ([#45](https://github.com/Da8sha/ai-for-developers-project-387/issues/45)) ([bc693dc](https://github.com/Da8sha/ai-for-developers-project-387/commit/bc693dcb5976c68057c9b9d2a301fc1a1c411810))
* **monitoring:** guard artifacts before publish and gate execute on agent success ([#45](https://github.com/Da8sha/ai-for-developers-project-387/issues/45)) ([9c9bc46](https://github.com/Da8sha/ai-for-developers-project-387/commit/9c9bc46d4d6e623b8da81dd5642594d6e6db73ed))
* **monitoring:** isolate agent from workspace files, excerpt prompt, journal in RUNNER_TEMP ([#45](https://github.com/Da8sha/ai-for-developers-project-387/issues/45)) ([374f5ed](https://github.com/Da8sha/ai-for-developers-project-387/commit/374f5edb3ac27bb9e468dacb4857edf64ab4fcef))
* **monitoring:** legacy existing_issue path and strict app_status resolution ([#45](https://github.com/Da8sha/ai-for-developers-project-387/issues/45)) ([c2d56ea](https://github.com/Da8sha/ai-for-developers-project-387/commit/c2d56ea4ef8d4ec98d4ffa9733b674f7ad06915b))
* **monitoring:** strict agent exit/outcome, legacy fingerprint aliases, marker stripping ([#42](https://github.com/Da8sha/ai-for-developers-project-387/issues/42)) ([96c98db](https://github.com/Da8sha/ai-for-developers-project-387/commit/96c98db011c96eff8cad11d47e5914574a03ab6d))
* **monitoring:** strict CLI agent-exit parsing and typed plugin check ([#43](https://github.com/Da8sha/ai-for-developers-project-387/issues/43)) ([7a18f0d](https://github.com/Da8sha/ai-for-developers-project-387/commit/7a18f0dbe1c764481593aa09a098e460cf8915c7))
* **slots:** мобильная пагинация без перекрытий и публикация Playwright-артефактов ([67b19ac](https://github.com/Da8sha/ai-for-developers-project-387/commit/67b19ac5158f28a99b1fbc0280ce24042d12826d))
* **slots:** перенос фокуса после возврата к ближайшим слотам ([f05ce94](https://github.com/Da8sha/ai-for-developers-project-387/commit/f05ce94979ab7b847655453296b6de7baa5e6893))
* рабочая ссылка Render в README, агентный анализ мониторинга и браузерный тест пагинации ([f3a2bc8](https://github.com/Da8sha/ai-for-developers-project-387/commit/f3a2bc8135be8e0c2f79c4b93223e6205a38d94b))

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
