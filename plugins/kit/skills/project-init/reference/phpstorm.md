# PhpStorm: деплой, исключения, File Watchers

## Где настройки

- **Исключения деплоя:** Settings → Build, Execution, Deployment → Deployment → сервер (например `ftp`) → вкладка **Excluded Paths**. С 2.3.0 руками туда не ходить: исключения дописывает хук kit `phpstorm-exclude.js` (ниже); руками — только если хук сообщил, что `deployment.xml` не разобран.
- **Автозаливка:** Settings → Build, Execution, Deployment → Deployment → **Options** → «Upload changed files automatically to the default server»: `Always` / `On explicit save action (Ctrl+S)` / `Never`. Флажок «Upload external changes» — заливать и правки, сделанные вне IDE (правки Claude). Быстрый переключатель — Tools → Deployment → Automatic Upload: `/kit:project-init` просит снять его на время настройки и включить в конце; записанное, пока он снят, само не уезжает — залить: правый щелчок → Deployment → Upload to.
- **File Watchers:** Settings → Tools → **File Watchers** — снять флажок у вотчера или удалить его.

## Что лежит в `.idea` (только читать; `excludedPath` дописывает только `phpstorm-exclude.js`)

- `.idea/deployment.xml`, компонент `PublishConfigData`:
  - `autoUpload="Always"` и `<option name="myAutoUpload" value="ALWAYS" />` — автозаливка при каждом сохранении;
  - `autoUploadExternalChanges="true"` — внешние правки тоже уезжают;
  - `serverName` — сервер по умолчанию;
  - `<excludedPath local="true" path="$PROJECT_DIR$/.kit" />` — исключения.
- `.idea/webServers.xml` — серверы: `url`, `rootFolder` (часто содержит домен, например `/www/alpha.example.com`), хост FTP. Пароли не читать и не выводить.
- `.idea/watcherTasks.xml` — вотчеры: `<TaskOptions isEnabled="true">`, `name`, `fileExtension`, `output`.

## Что исключать — хук `phpstorm-exclude.js`

Хук SessionStart плагина kit в kit-проекте при каждом старте сессии сверяет `.idea/deployment.xml` и дописывает недостающее каждому серверу, сопоставленному с корнем проекта (`local="$PROJECT_DIR$"`; сервер с подпапкой, например `dist`, не трогается). Только добавляет — ничего не удаляет и не меняет (кроме «Документы на сервере: да», ниже); сообщает строкой `[kit] Исключения PhpStorm: добавлено «ftp» — …` (её видят и пользователь, и Claude), а если записать не вышло или файл не разобран — просит добавить руками. Из git worktree (`.claude/worktrees/<имя>`) правит `.idea` основной папки. Руками: `node "${CLAUDE_PLUGIN_ROOT}/scripts/phpstorm-exclude.js" [--also a,b]` из корня проекта, сверка — `--check` (0 — всё на месте, 1 — не хватает, 2 — файл не разобран).

- Всегда: `.idea`, `.git`, `.claude`, `.kit` — служебные папки: в `.claude` правила `CLAUDE.md`, `settings.local.json` и `.claude/worktrees` — git worktree Claude Code (десктоп) с полной копией сайта; в `.kit` документы kit (журнал, план выкладки, `work/`, `archive/`), скрипты `/kit:server` `.kit/scripts`, снимки `.kit/visual` из-под админа, входящие ответы и отметка `/kit:sync`.
- Проект ещё не переехал (журнал в `docs/`) — и `docs`.
- Параметр «Документы на сервере: да» (с 2.6.0; `/kit:project-init` спрашивает его при автозаливке, с 2.15.2) — документы держат и на сервере, например чтобы открывать их по FTP: автозаливкой уезжают `.kit` (без `scripts`, `visual`, `inbox.jsonl`, `prod.json`), из `.claude` - только `CLAUDE.md` и `.htaccess` (с 4.0.0). Хук убирает исключения `.claude` и `.kit` целиком (единственное, что он удаляет) и исключает поимённо всё остальное в `.claude`, а также заранее `.claude/worktrees`, `.claude/settings.local.json` (появляются посреди сессии) и служебное `.kit` - `.kit/scripts`, `.kit/visual`, `.kit/inbox.jsonl`, `.kit/prod.json`; новое в `.claude` исключит на следующем старте — до того его закрывает `.htaccess`. Нет `.claude/.htaccess` или `.kit/.htaccess` - создаёт из шаблона `htaccess-deny` (свой не трогает). Если «Exclude items by name» (Settings → Build, Execution, Deployment → Deployment → Options) отсекает документы (`*.md`, `.kit`), хук предупреждает при каждом старте — этот список общий для проекта, его правит пользователь. После первой заливки — проверка снаружи `check-closed`: `/.claude/` и `/.kit/` должны отдавать 403 или 404. Ручная выкладка `.claude` и `.kit` по-прежнему не включает.
- Простые пути из «Не выкладывать» (`.gitignore`, `local/modules` — если модули лежат в проекте только для чтения, `bitrix`…); маски (`*.back*`) и `(кроме …)` PhpStorm не понимает — их учитывает только заливка по SSH (`ssh-deploy.js`).
- Если PhpStorm открыт и правку файла не подхватил (в Excluded Paths новых строк нет) — File → Reload All from Disk или перезапуск PhpStorm.

## Грабли

- Автозаливка работает, только пока PhpStorm открыт с этим проектом. После правки проверять, что изменение дошло до сервера.
- Удаление файла локально на сервере его **не удаляет** — удалять отдельно (Remote Host или `delete-list.php`), список — в «Удалить с сервера».
- Файл, открытый в редакторе PhpStorm с несохранёнными правками, при сохранении затрёт правку Claude.
- File Watchers срабатывают и на внешние правки (правки Claude), с задержкой 10–15 с: SCSS пересоберёт CSS, минификатор перезапишет `.min`. SCSS-исходники в проектах часто расходятся с CSS, правленым руками, — пересборка сотрёт ручные правки.
- MCP-сервер PhpStorm (встроенный) даёт инспекции, поиск, `git_status`, IDE-действия, но удалять файлы на сервере не умеет.
