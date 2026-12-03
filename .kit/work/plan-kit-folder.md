# План - документы kit в своей папке `.kit/`, kit 4.0 (этап 51)

> Задача = шаг kit 51.N; после каждой - `/kit:step-done` (просмотр изменений и один коммит), superpowers сам не коммитит. Строки чек-листа отмечает закрытие шага. Задачи идут сверху вниз: 51.2 даёт пути, 51.3-51.5 переводят на них скрипты, 51.6 - переезд, 51.7 - тексты навыков и шаблонов, 51.8 - правило оркестратора, 51.9-51.11 - выпуск и живые проверки. После каждой задачи `npm test` зелёный.
>
> Дополнение пользователя 2026-12-03 (после 51.1): правило «главный чат - оркестратор, чат на этап - исполнитель» задаёт сам kit (спек, Т-10) - задача 51.8; выпуск и проверки сдвинуты на номер.
>
> Исполнение (решение пользователя 2026-12-03): задачи 51.2-51.9 - субагентами, на задачу свежий исполнитель (Opus 5.5), отдельного проверяющего нет: изменения смотрит и тесты прогоняет общая сессия, она же закрывает задачу `/kit:step-done`; исполнитель не коммитит. Уровень рассуждений (`effort`) - `high`, для 51.3 и 51.6 - `xhigh`. После каждой задачи - остановка на проверку пользователем.

**Цель:** всё, что принадлежит kit, лежит в `.kit/`, а не в `.claude/`; чат этапа, запущенный главным чатом в той же папке в режиме обхода, проходит этап без отказов защиты приложения.

**Устройство:** пути kit - от константы `KIT_DIR` в `lib/project.js`; признак старого формата «журнал не в .kit» (`lib/journal.js`) отправляет на переезд; выкладка документов и исключения PhpStorm знают две закрытые папки (`.claude` - `CLAUDE.md` и `.htaccess`, `.kit` - документы); переезд - новый скрипт `kit-migrate.js`: переименования через git и коммит только индекса, незакоммиченная работа остаётся незакоммиченной по новым путям.

**Стек:** Node.js без зависимостей (скрипты, тесты `node --test`), Markdown (навыки, шаблоны), плагин Claude Code.

**Спек:** `.kit/work/spec-kit-folder.md` (до шага 51.10 - `.claude/docs/work/`) (Т-1...Т-10, согласован 2026-12-03, Т-10 дописан в тот же день).

## Чек-лист

- [x] 51.1 — спек и план этапа 51
- [x] 51.2 — папка kit в `lib/project.js`, признак старого формата в `lib/journal.js` (Т-2, Т-3)
- [x] 51.3 — выкладка документов: `isDocOnServer`, `lib/deploy.js`, `ssh-deploy.js --docs`, удаление старых копий (Т-5)
- [x] 51.4 — исключения PhpStorm, `check-closed.js`, защита снимков visual (Т-5)
- [x] 51.5 — служебные файлы kit: входящие, отметка `/kit:sync`, `secret-scan.js`, `pages.json`, `php-lint.js` (Т-1, Т-5)
- [x] 51.6 — `kit-migrate.js`: переезд с незакоммиченной работой (Т-4)
- [x] 51.7 — навыки, шаблоны и раздел переезда в `/kit:project-init` (Т-6)
- [x] 51.8 — правило оркестратора: главный чат и чат этапа (Т-10)
- [x] 51.9 — выпуск kit 4.0.0: версии, README, обзор (Т-8)
- [x] 51.10 — выпуск 4.0.0: отправка, установка, переезд этого репозитория (живая проверка 1)
- [ ] 51.11 — живые проверки 2 и 3, глобальные правила «Этапы»; этап закрыт (Т-9)

## Общие ограничения

- Текст для пользователя и для Claude - по-русски; имена в коде и команды - как есть. В новых текстах без длинного тире, кроме форматов kit (строки чек-листа, блоки `/kit:step-done`).
- Репозиторий публичный: только обезличенно; перед закрытием шага - `node tools/kit-denylist.js tree`.
- Файлы - UTF-8 без BOM, LF. Только встроенные модули Node.
- Имена из спека: папка `.kit`; `.kit/progress.md`, `.kit/deploy-prod.md`, `.kit/journal/`, `.kit/work/`, `.kit/archive/`, `.kit/scripts/` (проектные скрипты `/kit:server`), `.kit/scripts/visual/pages.json`, `.kit/visual/` (снимки, не в git), `.kit/inbox.jsonl` и `.kit/prod.json` (не в git), `.kit/.htaccess` (`Require all denied`, шаблон `skills/project-init/templates/htaccess-deny`).
- В `.kit/` не бывает файлов `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`.
- Одна раскладка: `.claude/docs`, `.claude/scripts`, `kit-inbox.jsonl`, `kit-prod.json` остаются только в `kit-migrate.js`, в `oldFormat`, в удалении старых копий на сервере (`OLD_DOCS` в `lib/deploy.js`, с 51.3) и в разделе переезда `/kit:project-init`; запасного чтения старых путей нет.
- Не трогать: `.claude/worktrees`, `.claude/skills` (`bitrix-skills.js`), `.claude/settings*.json`, чтение параметров `lib/params.js`, `kit-commit.js`.
- `.kit` - в «Не выкладывать» всегда; заливка документов (PhpStorm при «Документы на сервере: да», `ssh-deploy.js --docs`) эту запись пропускает, как сейчас запись `.claude`.
- Пределы тестов: `skills/step-done/SKILL.md` ≤ 14 336 байт (сейчас 14 332), `skills/matt/SKILL.md` ≤ 12 288 (сейчас 12 285) - правки в них только заменой путей, без новых фраз.
- Без `cd` в Bash, команды - из корня проекта.
- Перед закрытием шага: `npm test`, `claude plugin validate plugins/kit --strict`, `claude plugin validate . --strict`.

## На что смотреть при ревью

Случаи, которые спек подразумевает, а прямые тесты задач легко пропустят; у каждого - тест в своей задаче.
1. Переезд с незакоммиченной работой: правка в `.claude/docs/work/plan.md`, неотслеживаемый `spec.md` там же, правка `.claude/CLAUDE.md` вне параметров - в коммите переезда только переименования и правки параметров, `git status` после - те же изменения по новым путям (51.6).
2. Входящие ответы, накопленные до переезда: старые в `.claude/kit-inbox.jsonl`, новые (хук 4.0 до переезда) уже в `.kit/inbox.jsonl` - после переезда все в `.kit/inbox.jsonl`, старые первыми (51.6).
3. «Документы на сервере: да»: `.kit/scripts/*.php`, снимки, `inbox.jsonl`, `prod.json` не уезжают ни автозаливкой, ни `ssh-deploy.js --docs`; ручная выкладка `.kit` не везёт; `.htaccess` уходят первыми (51.3, 51.4).
4. Переезд при «Claude по SSH» и «да»: следующая заливка документов удаляет на сервере старые `.claude/docs/...` (51.3).
5. Повторный запуск переезда в уже переехавшем проекте - код 0 «нечего переносить», ничего не тронуто (51.6).

---

## 51.1 - спек и план этапа 51

Спек и этот план - в коммит через `/kit:step-done`: `STAGE: 51 — документы kit в своей папке .kit/, kit 4.0`; DOCS - строки `work/spec-kit-folder.md` и `work/plan-kit-folder.md` (`в работе, этап 51`); DECISIONS - выбранный подход (перенос в `.kit/`, переезд командой по одному, незакоммиченная работа переезжает с собой, `.kit` всегда в «Не выкладывать») и отвергнутые (из раздела «Подходы» спека); NEXT - `51.2`.

## 51.2 - папка kit в `lib/project.js`, признак старого формата в `lib/journal.js`

**Файлы:** `plugins/kit/scripts/lib/project.js`, `plugins/kit/scripts/lib/journal.js`, `tests/fixtures.js`, `tests/integration/make-it-project.js`, `tests/lib.test.js`, `tests/journal-lib.test.js` и тесты, которые падают от смены умолчаний.

**Интерфейсы (дают):**
- `KIT_DIR = '.kit'`, `JOURNAL_DEFAULTS = ['.kit/progress.md']` - экспорт `lib/project.js`;
- `kitInfo(dir)` дополнительно возвращает `kitRel: '.kit'`, `scriptsRel: '.kit/scripts'`, `inboxRel: '.kit/inbox.jsonl'`, `prodMarkRel: '.kit/prod.json'`, `htaccessRel: '.kit/.htaccess'`; `visualRel` и `planRel` - как были (от папки журнала);
- `oldFormat(info)` - признак `'журнал не в .kit'`; `oldFormatText` - «... переезд на формат kit 4.0».

1. Тесты в `tests/lib.test.js` и `tests/journal-lib.test.js`:
   - `kitInfo: по умолчанию журнал .kit/progress.md, служебные пути в .kit` - `journalRel === '.kit/progress.md'`, `docsRel === '.kit'`, `inboxRel === '.kit/inbox.jsonl'`, `prodMarkRel === '.kit/prod.json'`, `scriptsRel === '.kit/scripts'`, `visualRel === '.kit/visual'`;
   - `oldFormat: «Журнал: .claude/docs/progress.md» - признак «журнал не в .kit»`;
   - `oldFormat: параметра «Журнал» нет, есть .claude/docs/progress.md - признак «журнал не в .kit»`;
   - `oldFormat: журнал .kit/progress.md с частями - признаков нет`;
   - `oldFormatText: «переезд на формат kit 4.0»`.
2. `npm test` - новые тесты падают.
3. `lib/project.js`: константа, умолчания, поля `kitInfo`. `lib/journal.js`: в `oldFormat` проверка `^\.kit\/` вместо `^\.claude\/docs\/`; без журнала признак и тогда, когда есть `.claude/docs/progress.md` или `docs/progress.md`.
4. `tests/fixtures.js`: «Журнал: .kit/progress.md», «План выкладки: .kit/deploy-prod.md», `journalFiles(now, docs = '.kit')`, «Не выкладывать» с `.kit`; `make-it-project.js` - так же. Тесты выкладки, которые до 51.3 завязаны на `.claude/docs`, получают старый журнал явно (параметром заготовки) и переводятся в 51.3.
5. `npm test` - всё зелёное.

## 51.3 - выкладка документов: `isDocOnServer`, `lib/deploy.js`, `ssh-deploy.js --docs`, удаление старых копий

**Файлы:** `plugins/kit/scripts/lib/project.js`, `plugins/kit/scripts/lib/deploy.js`, `plugins/kit/scripts/ssh-deploy.js`, `tests/deploy-lib.test.js`, `tests/ssh-deploy.test.js`.

**Интерфейсы:**
- берут: `KIT_DIR`, `kitInfo(dir).htaccessRel` (51.2);
- дают: `CLAUDE_KEEP = ['CLAUDE.md', '.htaccess']` (из `.claude` при «да»), `KIT_LOCAL = ['scripts', 'visual', 'inbox.jsonl', 'prod.json']` (из `.kit` - никогда) - экспорт `lib/project.js`; `isDocOnServer(rel, info)` по этим спискам; `DOCS_HTACCESS = ['.claude/.htaccess', '.kit/.htaccess']` в `lib/deploy.js`. `DOCS_KEEP` остаётся до 51.4.

1. Тесты:
   - `isDocOnServer: .kit/work/a.md, .kit/progress.md, .claude/CLAUDE.md, .claude/.htaccess, .kit/.htaccess - да; .kit/scripts/01-x.php, .kit/visual/a.png, .kit/inbox.jsonl, .kit/prod.json, .claude/docs/a.md, .claude/settings.json - нет`;
   - `skipRules: .kit пропускается всегда` - `matchRules('.kit/work/a.md', skipRules(info))` истинно и без записи в «Не выкладывать»;
   - `docsRules: запись .kit в «Не выкладывать» документам не мешает`;
   - `docsChanges all: .claude/.htaccess и .kit/.htaccess первыми, затем документы .kit и .claude/CLAUDE.md, без scripts, visual, inbox.jsonl, prod.json`;
   - `docsChanges base: после переименования .claude/docs/a.md → .kit/a.md - .kit/a.md в upload, .claude/docs/a.md в del` (ревью, п. 4);
   - `ssh-deploy --docs: нет .kit/.htaccess - код 2, на сервер ничего не ушло`.
2. `npm test` - новые тесты падают.
3. `lib/project.js`: `CLAUDE_KEEP`, `KIT_LOCAL`, новый `isDocOnServer`. `lib/deploy.js`: `ALWAYS_SKIP` + `'/.kit'`; `docsRules` отбрасывает записи `.claude` и `.kit`; `docsChanges` - `git ls-files -- .kit .claude/CLAUDE.md .claude/.htaccess`, оба `.htaccess` первыми (какие есть на диске); удаления старых путей `.claude/docs/...` (кроме снимков `visual`) остаются в `del`, в том числе сторона переименования. `ssh-deploy.js`: при `--docs` нужен `.kit/.htaccess` (и `.claude/.htaccess`, если уезжает `.claude/CLAUDE.md`), тексты и комментарий использования.
4. Тесты выкладки, переведённые в 51.2 на старый журнал, - на `.kit`.
5. `npm test` - всё зелёное.

## 51.4 - исключения PhpStorm, `check-closed.js`, защита снимков visual

**Файлы:** `plugins/kit/scripts/phpstorm-exclude.js`, `plugins/kit/scripts/check-closed.js`, `plugins/kit/scripts/lib/visual/guard.js`, `plugins/kit/scripts/lib/project.js` (убрать `DOCS_KEEP`), `tests/phpstorm-exclude.test.js`, `tests/deployment.test.js`, `tests/remote-check.test.js`, `tests/visual-guard.test.js`.

**Интерфейсы (берут):** `CLAUDE_KEEP`, `KIT_LOCAL` (51.3), `kitInfo(dir).visualRel`.

1. Тесты:
   - `при «Документы на сервере: нет»: в Excluded Paths .idea, .git, .claude, .kit`;
   - `при «да» (не SSH): .claude и .kit убраны из исключений; исключены прочее содержимое .claude, .kit/scripts, .kit/visual, .kit/inbox.jsonl, .kit/prod.json; созданы .claude/.htaccess и .kit/.htaccess`;
   - `при «да»: .kit из «Не выкладывать» в Excluded Paths не возвращается`;
   - `«Exclude items by name» с .kit - предупреждение, что документы не уедут`;
   - `--check: нет .kit/.htaccess при «да» - код 1 с «нет .kit/.htaccess»`;
   - `check-closed без --dirs проверяет .claude и .kit, снимки .kit/visual пропускает`;
   - `visual guard: .kit в «Не выкладывать» - снимки считаются исключёнными, предупреждения нет`.
2. `npm test` - новые тесты падают.
3. `phpstorm-exclude.js`: `MUST = ['.idea', '.git', '.claude', '.kit']`; при открытых документах - `.claude/<прочее>` по `CLAUDE_KEEP`, `KIT_LOCAL` с приставкой `.kit/`, `EARLY` без `kit-inbox.jsonl` и `kit-prod.json`; `removeExclusions` для `.claude` и `.kit`; оба `.htaccess` создаются до записи `deployment.xml`; `blockedByName` знает `.kit`; `OPEN_NOTE` - про `.kit`. `check-closed.js`: папки по умолчанию `.claude,.kit`, в `ALWAYS_SKIP` - папка снимков из `kitInfo` вместо `.claude/docs/visual`. `guard.js`: предок `.kit` - исключение снимков, тексты предупреждений про `.kit`. `DOCS_KEEP` удалить.
4. `npm test` - всё зелёное.

## 51.5 - служебные файлы kit: входящие, отметка `/kit:sync`, `secret-scan.js`, `pages.json`, `php-lint.js`

**Файлы:** `plugins/kit/scripts/decision-inbox.js`, `plugins/kit/scripts/lib/prod.js`, `plugins/kit/scripts/prod-sync.js`, `plugins/kit/scripts/lib/prod-ssh.js`, `plugins/kit/scripts/lib/prod-ftp.js`, `plugins/kit/scripts/secret-scan.js`, `plugins/kit/scripts/lib/visual/config.js`, `plugins/kit/scripts/visual.js`, `plugins/kit/scripts/php-lint.js` и их тесты (`decision-inbox`, `prod-lib`, `prod-sync`, `secret-scan`, `visual-cli`, `php-lint`, `kit-exec`).

**Интерфейсы (дают):** `INBOX = '.kit/inbox.jsonl'` (`decision-inbox.js`), `MARK_FILE = '.kit/prod.json'` (`lib/prod.js`), `CONFIG_REL = '.kit/scripts/visual/pages.json'` (`lib/visual/config.js`), `CONSOLE_DIRS = ['/.kit/scripts/', '/skills/server/scripts/']` (`php-lint.js`) - строки из `KIT_DIR`, где модуль уже берёт `lib/project.js`.

1. Тесты:
   - `decision-inbox --hook пишет в .kit/inbox.jsonl` (папки `.kit` нет - создаётся);
   - `prod: отметка .kit/prod.json; .gitignore её не исключает - строка в info/exclude с .kit/prod.json`;
   - `prod-sync по SSH: файлы .kit/ на сервере не забираются и не разбираются`;
   - `prod-sync без SSH: .kit/ в скачанном - не файлы сайта`;
   - `secret-scan: .kit/inbox.jsonl, .kit/prod.json, .kit/visual/a.png не сканируются; .kit/work/a.md - сканируется`;
   - `php-lint: .kit/scripts/01-x.php проверяется`;
   - `visual: нет .kit/scripts/visual/pages.json - код 2, в тексте этот путь`.
2. `npm test` - новые тесты падают.
3. Пути в перечисленных модулях; `ALWAYS_PRUNE` в `lib/prod-ssh.js` + `'.kit'`; правила «не файлы сайта» в `lib/prod-ftp.js` - с `.kit` (если они уже строятся от `skipRules`, хватает 51.3 - проверить тестом); `secret-scan.js` - `.kit/visual`, `.kit/inbox.jsonl`, `.kit/prod.json` вместо старых; комментарии.
4. `npm test` - всё зелёное.

## 51.6 - `kit-migrate.js`: переезд с незакоммиченной работой

**Файлы:** создать `plugins/kit/scripts/kit-migrate.js`, `tests/kit-migrate.test.js`.

**Интерфейсы:**
- берут: `kitInfo`, `KIT_DIR` (51.2), `secret-scan.js --cached`, шаблон `htaccess-deny`;
- дают: запуск `node kit-migrate.js --check` и `node kit-migrate.js --go --id <ID>` из корня проекта; экспорт `mapPath(rel) → string | null`, `rewriteParams(text, version) → string`, `rewriteGitignore(text) → string`, `migrate(dir, { go, id }) → { code, lines }`.

Пути: `.claude/docs/X` → `.kit/X` (снимки `.claude/docs/visual/` → `.kit/visual/`), `.claude/scripts/X` → `.kit/scripts/X`, `.claude/kit-inbox.jsonl` → `.kit/inbox.jsonl`, `.claude/kit-prod.json` → `.kit/prod.json`; прочее - `null`.

Коды: 0 - перенесено (`--go`) или нечего переносить; 1 - есть что переносить (`--check`); 2 - нельзя: не kit-проект, нет git, в индексе уже есть подготовленные изменения, в `.kit/` есть отслеживаемые файлы или `progress.md`, есть и `.claude/kit-prod.json`, и `.kit/prod.json`, `secret-scan --cached` нашёл секрет (индекс оставлен как есть); 4 - аргументы.

Порядок `--go` (после проверок `--check`):
1) `.kit/.htaccess` из шаблона, если его нет, - первым, раньше документов;
2) отслеживаемые файлы - `git mv` по одному (в индекс уходит переименование содержимого из HEAD, правки остаются в рабочей копии);
3) неотслеживаемые и игнорируемые (новые спеки, снимки) - обычным перемещением;
4) `inbox.jsonl`: есть оба - строки старого файла, затем нового; `prod.json` - перемещением;
5) `.claude/CLAUDE.md` - «Журнал: .kit/progress.md», «План выкладки» с `.claude/docs/` → `.kit/`, `.kit` в «Не выкладывать», «Версия kit» - версия из `plugin.json`; `.gitignore` - убрать `!/.claude/scripts/`, `!/.claude/scripts/**`, `!/.claude/docs/`, `!/.claude/docs/**`, `/.claude/docs/visual/`, дописать `/.kit/visual/`, `/.kit/inbox.jsonl`, `/.kit/prod.json`. Оба файла правятся дважды: в рабочей копии и в версии из HEAD, которая кладётся в индекс (`git hash-object -w --stdin`, `git update-index --cacheinfo`) - их прочие незакоммиченные правки остаются незакоммиченными;
6) пустые `.claude/docs`, `.claude/scripts` - удалить;
7) `secret-scan.js --cached`;
8) `git commit -q -F -` без путей (только индекс), сообщение `<ID>: переезд на kit 4.0 - документы kit в .kit/`;
9) самопроверка: в коммите только R (переименования), M для `.claude/CLAUDE.md` и `.gitignore`, A для `.kit/.htaccess`; набор изменённых и неотслеживаемых файлов в `git status` - тот же, что до переезда, с новыми путями. Вывод: хеш коммита и строки «откуда → куда».

Пути в тексте правил `.claude/CLAUDE.md` скрипт не трогает - это правка Claude с согласия пользователя (51.7, раздел переезда).

1. Тесты (временные репозитории git):
   - `mapPath: .claude/docs/work/a.md → .kit/work/a.md, .claude/docs/visual/x.png → .kit/visual/x.png, .claude/scripts/01.php → .kit/scripts/01.php, .claude/kit-inbox.jsonl → .kit/inbox.jsonl, .claude/settings.json → null`;
   - `rewriteParams: «Журнал», «План выкладки», «Не выкладывать» + .kit, «Версия kit»; прочие строки без изменений`;
   - `rewriteGitignore: старые строки .claude/docs и .claude/scripts убраны, строки .kit дописаны один раз`;
   - `--check: код 1, список «откуда → куда», рабочая копия и индекс не изменились`;
   - `--go: коммит - переименования, CLAUDE.md, .gitignore, .kit/.htaccess; oldFormat пуст`;
   - `--go с незакоммиченной работой: правка .claude/docs/work/plan.md, неотслеживаемый .claude/docs/work/spec.md, правка CLAUDE.md вне параметров - в коммите их нет, после коммита те же изменения по новым путям` (ревью, п. 1);
   - `--go: входящие из .claude/kit-inbox.jsonl и .kit/inbox.jsonl склеены, старые первыми` (ревью, п. 2);
   - `в индексе подготовленные изменения - код 2, ничего не тронуто`;
   - `повторный запуск после переезда - код 0 «нечего переносить»` (ревью, п. 5).
2. `npm test` - новые тесты падают.
3. `kit-migrate.js` по порядку выше; комментарий в начале файла - назначение, запуск, коды, как у соседних скриптов.
4. `npm test` - всё зелёное.

## 51.7 - навыки, шаблоны и раздел переезда в `/kit:project-init`

**Файлы:** `plugins/kit/skills/project-init/SKILL.md`, `reference/phpstorm.md`, `reference/bitrix.md`, шаблоны `CLAUDE.md`, `progress.md`, `deploy-prod.md`, `gitignore-bitrix`, `gitignore-general`; навыки `server/SKILL.md`, `visual/SKILL.md`, `visual/reference/pages.md`, `step-done/SKILL.md`, `step-done/reference/ssh.md`, `matt/SKILL.md`, `matt/reference/autonomous.md`, `matt/reference/tracker.md`, `sync/SKILL.md`, `report/SKILL.md`; `plugins/kit/scripts/session-start.js` (если в тексте правил остались пути `.claude/` про документы); тесты `content.test.js`, `templates.test.js`, `session-start.test.js`.

1. Тесты:
   - `шаблон CLAUDE.md: «Журнал: .kit/progress.md», «План выкладки: .kit/deploy-prod.md», в «Не выкладывать» всегда .claude и .kit, нет .claude/docs`;
   - `шаблоны .gitignore: /.kit/visual/, /.kit/inbox.jsonl, /.kit/prod.json; нет !/.claude/docs/ и !/.claude/scripts/`;
   - `навыки, шаблоны и скрипты: нет .claude/docs, .claude/scripts, kit-inbox.jsonl, kit-prod.json вне kit-migrate.js, oldFormat, OLD_DOCS в lib/deploy.js и раздела переезда project-init`;
   - `project-init: раздел переезда вызывает kit-migrate.js --check и --go --id`;
   - пределы размера `step-done` и `matt` - прежние тесты.
2. `npm test` - новые тесты падают.
3. `/kit:project-init`: новый проект - сразу `.kit/`; раздел «Перенос `.claude/docs` в `.kit`» по Т-4 спека: исключения (`phpstorm-exclude.js --check`, код 1 - сначала п. 4.0), старые копии на сервере (`check-closed.js <адрес> --dirs .claude/docs`, лежащие на сервере - в DEPLOY `Удалить`), `kit-migrate.js --check` (показать), `--go --id <ID шага>`, пути `.claude/docs` в тексте правил - с согласия пользователя (Edit), при «да» - заливка документов (`.kit/.htaccess` первым) и `check-closed`; при «Claude по SSH» и «да» - сразу после `--go`: `ssh-deploy.js --docs --go --base <коммит до переезда>` (родитель коммита переезда): зальёт все документы `.kit` и удалит старые копии `.claude/docs` - иначе база шага по ID (`commitOfStep`) может оказаться самим коммитом переезда и старые копии не удалятся (находка исполнителя 51.3), закрытие `/kit:step-done` (SUMMARY - переезд и хеш его коммита), в итог пользователю - чаты этапов, открытые до переезда, знают старые пути. Переезд - только в главном чате (не в чате этапа): `kit-migrate.js` сам пишет `.claude/CLAUDE.md` и удаляет `.claude/docs`, а из чата этапа это была бы запись в `.claude` в обход защиты приложения (находка исполнителя 51.6). Раздел «Перенос `docs/` в `.claude/docs`» - цель `.kit/`. Признак «журнал не в .kit» - в список признаков переезда. Остальные навыки и шаблоны - замена путей. В ядре `step-done` фразу про отказ приложения не добавлять: места нет (4 байта), а текст отказа приложения сам велит сказать пользователю, что хотели поменять.
4. `npm test` - всё зелёное.

## 51.8 - правило оркестратора: главный чат и чат этапа

**Файлы:** `plugins/kit/scripts/session-start.js`, создать `plugins/kit/skills/step-done/reference/stage-chat.md`, `tests/session-start.test.js`, `tests/content.test.js`.

**Интерфейсы (дают):** `STAGE_CHAT_MARK = 'Чат этапа kit:'` и `orchestratorRules(info) → string[]` - экспорт `session-start.js`; в проекте Мэтта (`isMattProject`) - пустой массив.

Строки старта (две, после правила о документах; путь - как у правил Мэтта, к установленному плагину):
- «Главный чат - оркестратор (правило kit, глобальные правила его не отменяют): обсуди задачу, согласуй спеку и план этапа (шаг N.1 закрываешь сам), затем запусти чат этапа - порядок и шаблон задания в `<плагин>/skills/step-done/reference/stage-chat.md`; шаги этапа сам не делай, пока чат этапа работает - в проекте ничего не пиши.»
- «Задание начинается с «Чат этапа kit:» - ты чат этапа: проходи шаги плана с /kit:step-done, других чатов не запускай, этап закрой и отчитайся. Нет инструмента запуска чатов (терминал) - этапы идут в этом чате.»

`stage-chat.md` - по Т-10 спека, коротко:
1) когда запускать: спек и план согласованы, шаг N.1 закрыт; пользователь согласен начать этап;
2) перед запуском - AskUserQuestion: модель и уровень рассуждений, рекомендуемое сочетание первым с одной фразой почему; выше своих нельзя - так и сказать;
3) запуск `start_session`: `initiation` `user_asked`, `context` `fresh`, `use_worktree` false, режим разрешений - не передавать (наследуется), `title` «Этап N · <название>», `wake_when_done` true, `prompt` - шаблон задания, `background` - цель этапа и решения из журнала;
4) шаблон задания: первая строка `Чат этапа kit: этап N - <название>`; пути спека и плана; с какого шага начинать (по «Сейчас»); правила - шаги по плану, после каждого `/kit:step-done` с просмотром пользователя, других чатов не запускать, правку `.claude/CLAUDE.md` (отказ приложения) - передать пользователю для главного чата, в конце - закрытие этапа (`reference/stage-close.md`) и отчёт: шаги ✅ с тем, как проверено, отложенное и непроверенное отдельно;
5) пока чат этапа работает - главный в проекте не пишет, работу по этапу передаёт туда (`SendMessage`);
6) приёмка: «Сейчас» журнала, коммиты этапа (`git log`), отчёт пользователю простыми словами; следующий этап - после согласия пользователя;
7) проекты Мэтта - не действует, там `/kit:matt`.

1. Тесты:
   - `обычный проект: две строки оркестратора, путь к stage-chat.md установленного плагина`;
   - `проект Мэтта: строк оркестратора нет`;
   - `обычный проект, худший случай (длинное «Сейчас», старый формат, версия не отмечена, Always из worktree): additionalContext не больше 9 000 символов`;
   - `stage-chat.md: метка «Чат этапа kit:», start_session, use_worktree false, AskUserQuestion с моделью и уровнем рассуждений, /kit:step-done, stage-close.md`.
2. `npm test` - новые тесты падают.
3. `orchestratorRules` и вывод в `buildContext`; файл `stage-chat.md`.
4. `npm test` - всё зелёное.

## 51.9 - выпуск kit 4.0.0: версии, README, обзор

**Файлы:** `plugins/kit/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `README.md`, `.claude/docs/work/overview/build/*`, `tests/manifest.test.js`.

1. Версия 4.0.0 в `plugin.json` и `marketplace.json`; описание в `plugin.json` - без `.claude/docs`.
2. README: раскладка `.kit/`, что остаётся в `.claude/`, переезд проекта (`/kit:project-init`, незакоммиченная работа переезжает с собой), зачем (чаты этапов из главного чата), правило оркестратора (главный чат и чат этапа), что нового в 4.0.
3. Обзор: правки в `build/`, затем `node .claude/docs/work/overview/build/build.js`; собранные файлы не править.
4. `npm test`, оба `validate --strict`, `node tools/kit-denylist.js tree`.

## 51.10 - выпуск 4.0.0: отправка, установка, переезд этого репозитория

1. Слить в `master` основного checkout (если работа шла не в нём); `git push origin master` - только с согласия пользователя.
2. `claude plugin marketplace update claude-kit`, `claude plugin update kit@claude-kit`; новая сессия (хуки подхватываются при старте).
3. Хук старта сообщает о старом формате - `/kit:project-init` в этом репозитории: раздел переезда, `kit-migrate.js --check`, `--go --id 51.10`.
4. `.claude/CLAUDE.md` этого репозитория - пути `.claude/docs` в тексте (журнал, документы, обзор `node .kit/work/overview/build/build.js`) - с согласия пользователя; `tools/` - пути документов, если есть; README (ссылка на обзор в начале, общий спек в «Параметрах проекта», «Обзор» и «Журнал разработки» в «Разработке»), обзор (команда сборки в комментариях `build/build.js` и в подвале - затем пересборка), `tests/manifest.test.js` (путь к `overview.md`) - на `.kit/…` (находка исполнителя 51.9).
5. Проверка: `git -c core.quotepath=false show --stat -M HEAD~1` (коммит переезда) - переименования; хук старта без «в старом формате»; `/kit:step-done` шага 51.10 проходит (живая проверка 1).

## 51.11 - живые проверки 2 и 3, глобальные правила «Этапы»; этап закрыт

1. Живая проверка 2: Битрикс-проект выбирает пользователь (AskUserQuestion). В его чате - `/kit:project-init`, переезд при его «Документы на сервере»; `check-closed` - `.kit` и `.claude` закрыты или не на сервере; старые копии `.claude/docs` удалены или в «Удалить с сервера». Claude здесь даёт готовый промт для чата того проекта; результат - со слов пользователя и по журналу проекта.
2. Живая проверка 3: в том же проекте главный чат по правилу kit (`stage-chat.md`) запускает чат этапа (та же папка, режим обхода); тот узнаёт роль по метке задания и проходит шаг: правка плана в `.kit/work/`, проектный скрипт в `.kit/scripts/`, `/kit:step-done` с коммитом - без единого отказа; главный принимает результат по журналу.
3. Глобальные правила пользователя (вне репозитория, `~/.claude/CLAUDE.md`): раздел «Этапы - в одном чате» - пользователь решает (AskUserQuestion): убрать часть про чаты и подчинённые сессии (схему задаёт kit), удалить раздел целиком или оставить; сначала показать текст, записать только после согласия.
4. Закрытие этапа: сверка, спек и план - в `archive/` (`reference/stage-close.md`), `/kit:step-done` с NEXT `—`.
