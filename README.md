# Календарь звонков (продолжение)

Ссылка на готовое приложение: https://
dar8sy-ai-for-developers-project-387.onrender.com/

[![hexlet-check](https://github.com/Da8sha/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/Da8sha/ai-for-developers-project-387/actions)

Интегрируйте работу агентов в GitHub проект

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Как это должно работать: https://files.hexlet.app/a/2ipc5m

## Стек

- Разное

## Пагинация временных интервалов

- В интерфейсе слоты в блоке «Доступное время» показываются порциями по **24**;
  кнопка «Показать ещё 24» подгружает следующую порцию (`src/main.ts`, `index.html`).
- Публичный API `GET /public/event-types/{slug}/availability` возвращает слоты
  без серверной пагинации — до **500** слотов за запрос (`server/app.ts`).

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

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
