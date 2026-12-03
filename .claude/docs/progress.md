# Журнал работ — плагин kit (маркетплейс claude-kit)

> После каждого проверенного шага обновляется журнал и делается один коммит `ID: …`. После сжатия контекста и в новой сессии читать первым. Общий спек плагина заморожен на 2.18.0 — `.claude/docs/archive/spec-claude-kit.md`; спеки этапов и другие документы — раздел «Документы».

## Сейчас

- **Этап:** 51 — документы kit в своей папке .kit/, kit 4.0 (начат 2026-12-03); последний шаг 51.7 — навыки и шаблоны на .kit: /kit:project-init - новый проект сразу в .kit, п. 4.7 «Переезд на формат kit 4.0» с разделом «Перенос .claude/docs в .kit» (исключения, старые копии на сервере, kit-migrate.js --check и --go --id, пути в тексте правил с согласия, при «Claude по SSH» и «да» заливка документов с --base на коммите до переезда, закрытие /kit:step-done; только в главном чате); шаблоны CLAUDE.md, progress.md, deploy-prod.md, .gitignore (строки .kit совпадают с kit-migrate.js); справки phpstorm и bitrix; навыки server, visual, sync, report, step-done/ssh, matt - пути .kit; step-done 14 329 и matt 12 275 байт
- **Следующий шаг:** 51.8 — правило оркестратора: главный чат и чат этапа
- **Блокеры и открытые вопросы:** отложено (решение 2026-10-16, подтверждено этапом 39): короткий контекст — /clear после каждого шага и порог автосжатия autoCompactWindow 400K; это следующее облегчение kit (вариант Г) — вернуться после работы с kit 3.x в нескольких проектах

## Этапы

Части журнала: решения — `journal/decisions.md`, баги — `journal/bugs.md`, справочник и материалы заказчика — `journal/reference.md`, закрытые этапы — `journal/stages/`.

| Этап | Название | Файл |
|---|---|---|
| 0 | подготовка | `journal/stages/stage-00.md` |
| 1 | каркас и библиотека | `journal/stages/stage-01.md` |
| 2 | хуки | `journal/stages/stage-02.md` |
| 3 | инструменты | `journal/stages/stage-03.md` |
| 4 | агенты | `journal/stages/stage-04.md` |
| 5 | скиллы | `journal/stages/stage-05.md` |
| 6 | проверка и выпуск | `journal/stages/stage-06.md` |
| 8 | SSH: `/kit:server` (SSH, иначе Командная PHP-строка) | `journal/stages/stage-08.md` |
| 9 | правки после выпуска 2.0 | `journal/stages/stage-09.md` |
| 10 | снимки публичной части: `/kit:visual` | `journal/stages/stage-10.md` |
| 11 | папка документов `.claude/docs` и исключения PhpStorm | `journal/stages/stage-11.md` |
| 12 | файл-канал `kit-exec.php` и баги канала `/kit:server` | `journal/stages/stage-12.md` |
| 13 | разбор открытых багов плагина | `journal/stages/stage-13.md` |
| 14 | исправления по code-review плагина kit (К31–К40) | `journal/stages/stage-14.md` |
| 15 | обзор плагина для GitHub | `journal/stages/stage-15.md` |
| 16 | удалённый репозиторий проекта (работа с другого компьютера) | `journal/stages/stage-16.md` |
| 17 | исправление багов К42–К50 (после этапа 16) | `journal/stages/stage-17.md` |
| 18 | документы проекта и на сервере: параметр «Документы на сервере» | `journal/stages/stage-18.md` |
| 19 | скиллы Битрикса в проекте: `/kit:project-init` ставит их в `.claude/skills` | `journal/stages/stage-19.md` |
| 20 | публичный репозиторий: обезличивание, лицензия MIT, локальная защита от утечек, история одним чистым коммитом, выпуск 2.7.1 | `journal/stages/stage-20.md` |
| 21 | история проекта: что делали, как проверили, почему так решили | `journal/stages/stage-21.md` |
| 22 | автосбор ответов AskUserQuestion | `journal/stages/stage-22.md` |
| 23 | сверка этапа при закрытии | `journal/stages/stage-23.md` |
| 24 | /kit:why, почему так сделано | `journal/stages/stage-24.md` |
| 25 | /kit:report, отчёт для заказчика | `journal/stages/stage-25.md` |
| 26 | чек-лист в планах, журнал по частям, обновлённый обзор | `journal/stages/stage-26.md` |
| 27 | уборка документов | `journal/stages/stage-27.md` |
| 28 | коммит шага скриптом `kit-commit.js` вместо агента git-keeper (К54) | `journal/stages/stage-28.md` |
| 29 | просмотр изменений перед коммитом в `/kit:step-done` (идея 1 из `MyIdeas.md`) | `journal/stages/stage-29.md` |
| 30 | К55: `/kit:project-init` не спрашивал «Документы на сервере» | `journal/stages/stage-30.md` |
| 31 | `/kit:project-init`: вопрос о выкладке после SSH, автозаливка выключена на время настройки, этап 0 — инициализация (идеи 1 и 3 раздела «Новые идеи и замечания» `MyIdeas.md`) | `journal/stages/stage-31.md` |
| 32 | выкладка «Claude по SSH» и один сервер на проект (прод или дев) (идеи 1 и 2 раздела «Новые идеи и замечания» `MyIdeas.md`) | `journal/stages/stage-32.md` |
| 33 | баги К56–К60 режима «Claude по SSH» (после этапа 32), выпуск 2.17.1 | `journal/stages/stage-33.md` |
| 34 | К61: ложная находка secret-scan на склейке строк, ключи SERVER_KEY/PRIVATE_KEY/SECRET_KEY и серверный ключ SmartCaptcha, выпуск 2.17.2 | `journal/stages/stage-34.md` |
| 35 | «Документы на сервере» в режиме «Claude по SSH» (замечание пользователя 2026-10-15: при «Документы на сервере: да» режим SSH не заливал `.claude`, как автозаливка PhpStorm) | `journal/stages/stage-35.md` |
| 36 | облегчение kit: закрытие шага скриптами, один формат, без двойного учёта | `journal/stages/stage-36.md` |
| 37 | плагин aspro: сверка доработок с обновлением решений Аспро | `journal/stages/stage-37.md` |
| 38 | отметка версии kit в проекте | `journal/stages/stage-38.md` |
| 39 | исследование: хранить документацию или хватит git (идея №5) | `journal/stages/stage-39.md` |
| 40 | исправления плагина aspro по проверке на настоящем обновлении | `journal/stages/stage-40.md` |
| 41 | исправления kit и aspro по живой проверке обновления Аспро на стенде | `journal/stages/stage-41.md` |
| 42 | исправления kit и aspro по второму прогону проверки на стенде (kit 3.2.0, aspro 1.2.0) | `journal/stages/stage-42.md` |
| 43 | исправления aspro по третьему прогону проверки на стенде (aspro 1.2.1) | `journal/stages/stage-43.md` |
| 44 | /kit:report: отчёт в задачу от имени пользователя, неформально, общими словами | `journal/stages/stage-44.md` |
| 45 | `.settings.php` модулей D7 в git: сужение запрета secret-scan | `journal/stages/stage-45.md` |
| 46 | ложная находка secret-scan на версии пакета в lock-файлах npm, выпуск kit 3.2.4 | `journal/stages/stage-46.md` |
| 47 | система Мэтта Покока в kit-проектах | `journal/stages/stage-47.md` |
| 48 | прод главный: синхронизация с продом по команде /kit:sync | `journal/stages/stage-48.md` |
| 49 | правила kit по опыту проектов: ограничение kit не обходить молча, перезагрузка при проверке страницы, выпуск 3.4.3 | `journal/stages/stage-49.md` |
| 50 | /kit:report в блоке кода для копирования в Битрикс24, выпуск 3.4.4 | `journal/stages/stage-50.md` |
| 51 | документы kit в своей папке .kit/, kit 4.0 | ниже |

## Документы

| Файл | О чём | Статус |
|---|---|---|
| archive/spec-claude-kit.md | спек плагина kit до 2.18.0 | готово — заморожен на 2.18.0 |
| work/MyIdeas.md | замечания и идеи пользователя к плагину: замечания 1–4 закрыты (этапы 11–12), идея 1 — просмотр перед коммитом сделана (этап 29, 2.15.0), идея 2 — `.agents` вместо `.claude` закрыта решением №25; «Новые идеи и замечания» (2026-10-15): 3 (этап 0 = инициализация) сделана (этап 31, 2.16.0), 1 (выкладка в `/kit:project-init`, вариант «Claude по SSH») — частично этапом 31 (2.16.0), полностью этапом 32 (2.17.0), 2 сделана (этап 32, 2.17.0), 4 (отметка версии kit) сделана (этап 38, 3.1.0), 5 (документы или git) исследована (этап 39): пока kit 3.1, в будущем короткий контекст | постоянный |
| archive/plan-docs.md | план этапа 11 — папка документов и исключения PhpStorm | готово, этап 11 (2026-09-28) |
| archive/plan-claude-kit.md | план этапов 0–6 — каркас плагина | готово, этапы 0–6 (2026-09-24) |
| archive/plan-ssh.md | план этапа 8 — SSH, `/kit:server` | готово, этап 8 (2026-09-24) |
| archive/plan-visual.md | план этапа 10 — `/kit:visual` | готово, этап 10 (2026-09-28) |
| archive/plan-console.md | план этапа 12: файл-канал `kit-exec.php` для Битрикса без SSH и баги канала `/kit:server` (К13, К14, К16, К20), версия 2.4.0 | готово, этап 12 (2026-09-30) |
| work/overview/ | обзор устройства плагина kit со схемами: overview.md для GitHub, overview.html для браузера, схемы img/*.svg, генератор build/ (правки — в build/, собранные файлы не править) | постоянный |
| archive/plan-remote.md | план этапа 16: удалённый репозиторий проекта (задачи 16.3–16.9) | готово, этап 16 (2026-09-30) |
| archive/plan-history.md | план этапа 21: история проекта (задачи 21.1–21.4) | готово, этап 21 (2026-10-05) |
| archive/plan-journal.md | план этапа 26: чек-лист в планах, журнал по частям, обзор (задачи 26.1–26.7) | готово, этап 26 (2026-10-05) |
| archive/spec-commit.md | спек этапа 28: коммит шага скриптом `kit-commit.js` вместо агента git-keeper (К54) | готово, этап 28 (2026-10-05) |
| archive/plan-commit.md | план этапа 28 (задачи 28.1–28.4) | готово, этап 28 (2026-10-05) |
| archive/spec-claude-ssh.md | спек этапа 32: выкладка «Claude по SSH», один сервер на проект (прод или дев) | готово, этап 32 (2026-10-15) |
| archive/plan-claude-ssh.md | план этапа 32 (задачи 32.1–32.7) | готово, этап 32 (2026-10-15) |
| archive/spec-ssh-docs.md | спек этапа 35: «Документы на сервере» в режиме «Claude по SSH» (`ssh-deploy.js --docs`, п. 3в `/kit:step-done`, вопрос в `/kit:project-init`) | готово, этап 35 (2026-10-16) |
| archive/plan-ssh-docs.md | план этапа 35 (задачи 35.1–35.3) | готово, этап 35 (2026-10-16) |
| archive/spec-light.md | спек этапа 36: облегчение kit — закрытие шага скриптами, один формат, без двойного учёта | готово, этап 36 (2026-10-16) |
| archive/plan-light.md | план этапа 36 (задачи 36.1–36.8) | готово, этап 36 (2026-10-16) |
| archive/spec-aspro.md | спек этапа 37: плагин aspro (Т-1…Т-9) | готово, этап 37 (2026-10-18) |
| archive/plan-aspro.md | план этапа 37 | готово, этап 37 (2026-10-18) |
| archive/research-docs.md | исследование идеи №5: хранить документацию проекта или хватит git — лучшие практики 2025–2026, замер по записям сессий kit-проектов, варианты А–Г, решение пользователя (пока kit 3.1, в будущем короткий контекст) | готово, этап 39 (2026-10-19) |
| archive/spec-matt.md | спек этапа 47: система Мэтта Покока в kit-проектах (выбор в /kit:project-init, общая сессия и исполнитель на тикет, режим без пользователя, хуки) | готово, этап 47 (2026-10-29) |
| archive/plan-matt.md | план этапа 47 (задачи 47.1–47.9; исполнение субагентами, effort high, для хуков xhigh) | готово, этап 47 (2026-10-29) |
| archive/research-matt.md | сводка глубокого исследования перед выпуском 3.3.0: находки Р-1…Р-23, отложенное в 3.3.1, чек-лист живой проверки (не проводилась — решение 2026-10-29) | готово, этап 47 (2026-10-29) |
| archive/spec-prod.md | спек этапа 48: прод главный, синхронизация с продом по команде /kit:sync | готово, этап 48 (2026-10-30) |
| archive/plan-prod.md | план этапа 48 (задачи 48.1–48.12) | готово, этап 48 (2026-10-30) |
| work/spec-kit-folder.md | спек этапа 51: документы kit в своей папке .kit/ (kit 4.0), переезд проектов, правило оркестратора (Т-10) | в работе, этап 51 |
| work/plan-kit-folder.md | план этапа 51 (задачи 51.1–51.11; 51.8 — правило оркестратора; исполнение субагентами, effort high, для 51.3 и 51.6 xhigh) | в работе, этап 51 |

## Этап 51 — документы kit в своей папке .kit/, kit 4.0

| Шаг | Статус | Что сделано | Как проверено |
|---|---|---|---|
| 51.1 | ✅ | спек и план этапа 51: всё, что принадлежит kit, переезжает из .claude в .kit/ (kit 4.0), чтобы чат этапа, запущенный главным чатом в той же папке, снова работал в режиме обхода без отказов защиты приложения; переезд проектов - kit-migrate.js через /kit:project-init | пробный чат из главного (та же папка, режим обхода): Write и Edit в .kit/ прошли, Write в .claude/docs - отказ хука приложения, сверено по диску; спек прочитан субагентом глазами исполнителя (2 вопроса, оба закрыты: незакоммиченная работа - решение пользователя, .kit в «Не выкладывать» - по образцу .claude); спек и план согласованы пользователем; npm test 1056/1059 (3 пропущены), validate --strict плагина и маркетплейса - пройдены |
| 51.2 | ✅ | папка kit .kit: константа KIT_DIR, журнал по умолчанию .kit/progress.md, служебные пути kitInfo (scripts, inbox.jsonl, prod.json, .htaccess) в .kit; журнал в .claude/docs - старый формат «журнал не в .kit» с подсказкой о переезде на kit 4.0, kit-step.js и kit-journal.js проверяют старый формат раньше «журнала нет»; заготовки тестов на .kit; спек и план дополнены правилом оркестратора (Т-10, шаг 51.8) | npm test 1059/1066 (7 пропущены: 3 симлинка на Windows, 4 ssh-probe без sh при запуске из PowerShell; у исполнителя из Bash - 1062/1065, 3 пропущены); новые тесты kitInfo, oldFormat, oldFormatText, kit-journal и kit-step при журнале в .claude/docs, хук старта о переезде; validate --strict плагина и маркетплейса пройдены; kit-denylist tree - чисто |
| 51.3 | ✅ | выкладка документов на .kit: CLAUDE_KEEP и KIT_LOCAL в lib/project.js, isDocOnServer - .claude/CLAUDE.md, .claude/.htaccess и .kit без scripts, visual, inbox.jsonl, prod.json; .kit в ALWAYS_SKIP (ручная выкладка не везёт), docsRules пропускает записи .claude и .kit; оба .htaccess первыми; заливка документов после переезда удаляет на сервере старые .claude/docs (кроме снимков), .htaccess через --docs не удаляется; ssh-deploy.js --docs без .kit/.htaccess - код 2; в плане - заливка с --base при переезде в режиме SSH | npm test из Bash 1069/1072 (3 пропущены, симлинки на Windows); новые тесты skipRules, docsRules, docsChanges all и base (после git mv старая сторона в del, удаления вне документов не попадают), сквозной тест через локальный sh: после переезда документы .kit залиты, старые .claude/docs удалены, снимок, .claude/CLAUDE.md, .claude/scripts и удалённый в шаге b.php на сервере остались; код удаления просмотрен общей сессией; kit-denylist tree - чисто |
| 51.4 | ✅ | исключения PhpStorm для двух папок: при «Документы на сервере: нет» и «Claude по SSH» - .idea, .git, .claude, .kit; при «да» .claude и .kit открываются, исключаются прочее в .claude (кроме CLAUDE.md и .htaccess), служебное заранее и .kit/scripts, .kit/visual, .kit/inbox.jsonl, .kit/prod.json; оба .htaccess создаются до записи deployment.xml; предупреждение «Exclude items by name» знает .kit и журнал; check-closed.js по умолчанию проверяет .claude и .kit, снимки - по папке из kitInfo; подсказки защиты снимков про .kit; DOCS_KEEP удалён | npm test из Bash 1075/1078 (3 пропущены, симлинки на Windows); новые тесты: старая .claude/docs при «да» исключается, нет .kit/.htaccess - --check код 1 и хук создаёт, нет обоих - создаются оба, .kit файлом - deployment.xml не тронут, «Exclude items by name» с .kit, снятие .claude и .kit одним вызовом, check-closed без --dirs, guard с .kit в «Не выкладывать»; код исключений просмотрен общей сессией; kit-denylist tree - чисто |
| 51.5 | ✅ | служебные файлы kit в .kit: входящие ответы .kit/inbox.jsonl (хук создаёт папку), отметка /kit:sync .kit/prod.json (строка в info/exclude с новым путём), /kit:sync по SSH не забирает .kit (ALWAYS_PRUNE), по FTP - через ALWAYS_SKIP, secret-scan не сканирует .kit/visual, .kit/inbox.jsonl, .kit/prod.json, список страниц /kit:visual .kit/scripts/visual/pages.json, php-lint проверяет .kit/scripts; kit-step.js и kit-commit.js берут путь входящих из decision-inbox.js без правок; старые пути в скриптах остались только в oldFormat и OLD_DOCS | npm test из Bash 1081/1084 (3 пропущены, симлинки на Windows); новые тесты: хук входящих пишет в .kit/inbox.jsonl, отметка .kit/prod.json и info/exclude, prod-sync по SSH и без SSH не трогает .kit, secret-scan по .kit, php-lint по .kit/scripts, visual без .kit/scripts/visual/pages.json - код 2; kit-denylist tree - код 0 |
| 51.6 | ✅ | скрипт переезда kit-migrate.js: --check (только читает: «откуда → куда», правки параметров и .gitignore, что останется незакоммиченным, препятствия) и --go --id (сначала .kit/.htaccess, перенос файлов на диске с откатом при сбое, склейка входящих, параметры в .claude/CLAUDE.md и .gitignore в рабочей копии и в версии HEAD, индекс одной командой update-index --index-info, secret-scan --cached, коммит только индекса, самопроверка состава коммита и git status до и после); печатает коммит до переезда - базу для ssh-deploy.js --docs --base; коды 0-4 | npm test из Bash 1097/1100 (3 пропущены, симлинки на Windows); kit-migrate.test.js 16/16: mapPath, rewriteParams, rewriteGitignore, --check без изменений, --go - коммит из одних R100 и разрешённых M/A, незакоммиченная работа по новым путям, склейка входящих, подготовленные изменения - код 2, повтор - код 0, нет .gitignore, оба prod.json - код 2, --go без --id - код 4, сотни файлов, CRLF при autocrlf, откат при сбое переноса, находка secret-scan - код 2; сухой прогон --check на этом репозитории: 95 файлов, код 1, ничего не изменено; код индекса, отката и самопроверки просмотрен общей сессией; kit-denylist tree - код 0 |
| 51.7 | ✅ | навыки и шаблоны на .kit: /kit:project-init - новый проект сразу в .kit, п. 4.7 «Переезд на формат kit 4.0» с разделом «Перенос .claude/docs в .kit» (исключения, старые копии на сервере, kit-migrate.js --check и --go --id, пути в тексте правил с согласия, при «Claude по SSH» и «да» заливка документов с --base на коммите до переезда, закрытие /kit:step-done; только в главном чате); шаблоны CLAUDE.md, progress.md, deploy-prod.md, .gitignore (строки .kit совпадают с kit-migrate.js); справки phpstorm и bitrix; навыки server, visual, sync, report, step-done/ssh, matt - пути .kit; step-done 14 329 и matt 12 275 байт | npm test из Bash 1100/1103 (3 пропущены, симлинки на Windows); новые тесты: раздел переезда project-init (вызовы kit-migrate.js, --base, только главный чат, порядок пунктов), нет старых путей в навыках, шаблонах и скриптах вне переезда, oldFormat и OLD_DOCS, заливка документов в ssh.md, шаблоны .gitignore - строки .kit и rewriteGitignore(шаблон) без изменений, шаблон CLAUDE.md; раздел переезда прочитан общей сессией; validate --strict плагина и маркетплейса пройдены; kit-denylist tree - код 0 |
| 51.8 | ⏳ | правило оркестратора: главный чат и чат этапа | |
