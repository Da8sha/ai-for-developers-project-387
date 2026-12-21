# Календарь звонков (продолжение)

Ссылка на готовое приложение: https://
dar8sy-ai-for-developers-project-387.onrender.com/

[![hexlet-check](https://github.com/Da8sha/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/Da8sha/ai-for-developers-project-387/actions)

Интегрируйте работу агентов в GitHub проект

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Как это должно работать: https://files.hexlet.app/a/2ipc5m

## Стек

- Разное

## Установка

<!-- Опишите установку: клонирование, зависимости, переменные окружения -->

```bash
git clone https://github.com/Da8sha/ai-for-developers-project-387.git
cd ai-for-developers-project-387
```

## Использование

<!-- Добавьте примеры запуска и запись asciinema — именно это смотрит работодатель -->

## GitHub Actions агент (OpenCode)

Агент OpenCode запускается вручную по команде в комментарии к Issue или Pull
Request и выполняет задачу автора комментария: работает с кодом, скиллами и
GitHub Issues, а итог публикует комментарием в том же Issue/PR. За запуск
отвечает workflow [`.github/workflows/opencode.yml`](.github/workflows/opencode.yml).

| Параметр            | Значение                                                               |
| ------------------- | ---------------------------------------------------------------------- |
| Версия CLI          | `@opencode/cli@2.5.1`                                                  |
| Модель              | `opencode/deepseek-v4.1-flash`                                         |
| События             | `issue_comment` и `pull_request_review_comment` (создание комментария) |
| Кто может запустить | Только OWNER, MEMBER или COLLABORATOR репозитория; не боты, не fork-PR |

### Команды вызова

Команда пишется в начале комментария к Issue или PR (допустимы ведущие пробелы):

- `/oc <запрос>`
- `/opencode <запрос>`

Без такой команды запуск пропускается. Если запрос соответствует скиллу,
укажите его явно — скиллы `to-tickets` и `implement-spec` не подхватываются
автоматически (`disable-model-invocation: true` в их `SKILL.md`):

```text
/oc @to-spec Зафиксируй уже обсуждённое в Issue спецификацией
/opencode Загрузи скилл с ID to-tickets и разбей спецификацию на тикеты
/oc Исправь опечатку в README и опубликуй результат комментарием
```

Скиллы лежат в репозитории (`.agents/skills/`: `to-spec`, `to-tickets`,
`implement-spec`) и попадают на runner через checkout — установки на машине
разработчика не требуется.

### Необходимые секреты GitHub

| Секрет               | Для чего                                                  |
| -------------------- | --------------------------------------------------------- |
| `OPENCODE_API_KEY`   | Доступ к модели OpenCode                                  |
| `AGENT_GITHUB_TOKEN` | Только `git push` отдельной ветки и создание Pull Request |

Комментарии и работу с Issues агент выполняет встроенным `GITHUB_TOKEN`
(права `contents/issues/pull-requests: write`). Значения секретов агент не
печатает в лог, комментарии или коммиты.

### Результаты работы

- Ответ агента — комментарий в том же Issue/PR, откуда пришёл вызов.
- Полный лог — вкладка **Actions → opencode → <запуск>** у соответствующего
  комментария-триггера.

### Как остановить текущий запуск

Во вкладке **Actions** открыть текущий запуск workflow `opencode` и нажать
**Cancel workflow**. Запуск также остановится по таймауту 60 минут. Учтите:
при `concurrency` с `cancel-in-progress: false` второй вызов по тому же
Issue/PR не отменяет текущий запуск, а встаёт в очередь.

### Как отключить workflow

**Actions → opencode → Disable workflow** (отключается обратимо, правки кода
не требует). Альтернатива — удалить или переименовать файл
`.github/workflows/opencode.yml`. Не путайте с
`.github/workflows/hexlet-check.yml` — его удалять и переименовывать нельзя.

### Операции с ветками и Pull Request

- Агент может запушить изменения **только в отдельную ветку**, созданную для
  задачи, — напрямую в `main` коммитить нельзя (правило в промпте workflow;
  для push используется только `AGENT_GITHUB_TOKEN`).
- Агент может создать Pull Request из этой ветки.
- Слияние (merge) Pull Request агент не выполняет и не комментирует PR от
  имени встроенного токена для push: `persist-credentials: false` при checkout
  не даёт случайно запушить встроенным `GITHUB_TOKEN`.

### Автоматический триаж Issues

Отдельный workflow [`.github/workflows/opencode-triage.yml`](.github/workflows/opencode-triage.yml)
запускает агента OpenCode при создании нового Issue и выполняет только
первичную классификацию — без реализации и без Pull Request. Ручной запуск
`/oc` (`.github/workflows/opencode.yml`) этим не затрагивается.

**Принцип работы:** на `issues: [opened]` агент читает обращение, ставит
`needs-triage` (нужна оценка мейнтейнера) или `needs-info` (не хватает данных
от автора) и публикует один комментарий-итог. Метки `ready-for-agent` /
`ready-for-human` агент **не ставит**, а только предлагает в комментарии —
готовность подтверждает мейнтейнер вручную.

**Фильтры (пропуск без запуска агента):**

- событие не `opened` (закрытые и отредактированные Issue не обрабатываются),
  а также Pull Request вместо Issue;
- автор — бот или `github-actions[bot]`, либо не OWNER/MEMBER/COLLABORATOR
  репозитория (обращения внешних пользователей автотриаж не обрабатывает);
- на Issue уже есть метка `ready-for-agent`, `ready-for-human` или `wontfix`
  (готовые/согласованные тикеты) — проверка на уровне job в workflow;
- повторный запуск: если в комментариях уже есть маркер
  `<!-- opencode-autotriage -->`, агент завершается без действий, дублей
  комментариев и меток не будет (плюс `concurrency` по номеру Issue).

**Права и ограничения:** workflow получает только `contents: read` и
`issues: write` встроенного `GITHUB_TOKEN`; `AGENT_GITHUB_TOKEN` не
передаётся, push и PR агенту недоступны. Запрещено: менять код, создавать
ветки/PR, закрывать Issue, запускать реализацию, править согласованную
спецификацию. Нужен секрет `OPENCODE_API_KEY` (тот же, что у ручного агента).

**Проверка:** создать тестовое Issue — агент должен сам оставить комментарий
с маркером и поставить метку; Issue с меткой `ready-for-agent` должен быть
пропущен (нет запуска в Actions). Тестовые Issue потом закрыть вручную.

**Диагностика ошибок:** вкладка **Actions → opencode-triage → запуск**:
`skipped` на job `if` — сработал фильтр меток/бота; падение шага
`Skip already-triaged issue` — нет доступа `gh` к Issue; падение запуска
агента — проверить секрет `OPENCODE_API_KEY` и лог CLI. Повторный запуск
(Re-run) безопасен: маркер в комментариях не даст создать дубль.

### Автоматическое ревью Pull Request

Отдельный workflow [`.github/workflows/opencode-review.yml`](.github/workflows/opencode-review.yml)
независимо проверяет каждый PR по критериям из [`REVIEW.md`](REVIEW.md) и
только комментирует результат — код не правит, статус ревью не ставит,
PR не мержит. Запускается по `pull_request` (`opened`/`synchronize`/`reopened`),
пропускает draft-PR, fork-PR, ботов и PR с маркером `[skip-review]` в описании.
Права минимальные: `contents: read` + `pull-requests: write`, без
`AGENT_GITHUB_TOKEN`. Тайм-аут job — 20 минут (вызов модели — 15), новый коммит
в PR отменяет ещё идущее ревью предыдущего состояния (`concurrency`,
`cancel-in-progress: true`). Агент сам запускает lint/typecheck/релевантные
тесты по diff и публикует один комментарий с маркером
`<!-- opencode-autoreview -->`: замечания по категориям REVIEW.md с
серьёзностью и `file:line` плюс блок выполненных проверок.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
