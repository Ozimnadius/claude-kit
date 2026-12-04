# План - сверка решений о коде со скиллами проекта; kit без системы Мэтта (этап 56, kit 5.0.0)

> Задача = шаг kit 56.N; после каждой - `/kit:step-done` (просмотр изменений пользователем и один коммит), superpowers сам не коммитит. Строки чек-листа отмечает закрытие шага.
>
> Исполнение (правило kit 4.0): 56.1 и 56.1а закрывает главный чат; 56.2-56.3 проходит чат этапа (тот же, что начинал 56.2; сам или своими субагентами - на его усмотрение); после каждого шага - остановка на проверку пользователем. Правку «Версия kit» в `.claude/CLAUDE.md` этого репозитория после установки 5.0.0 делает главный чат.
>
> 56.1а (2026-12-04): объём расширен - система Мэтта убирается из kit, выпуск 5.0.0 вместо 4.2.1; прежний шаг 56.2 (сверка со скиллами) входит в новый 56.2.

**Цель:** в проекте со скиллами строка старта требует сверять решения о коде в спеке и плане со скиллами и ставить опору «(скилл: <имя>)» / «(скилл: нет)»; системы Мэтта в kit нет.

**Устройство:** `skillsRule(info)` в `session-start.js` и строка в `templates/spec.md` (уже в рабочей папке); удаление `skills/matt/`, `matt-skill.js`, `guard-matt.js` (+ `hooks.json`), `lib/matt.js`, Мэтт-веток в `session-start.js`, `guard-bash.js`, `project-init`, `stage-chat.md`; `projectRoot` - в `lib/project.js`; выпуск 5.0.0 с README и обзором.

**Стек:** Node.js без зависимостей, тесты `node --test`.

**Спек:** `.kit/work/spec-skills-check.md` (Т-1...Т-13, расширен 2026-12-04).

## Чек-лист

- [x] 56.1 — спек и план этапа 56
- [ ] 56.2 — kit без системы Мэтта и строка старта о сверке со скиллами (Т-1...Т-12)
- [ ] 56.3 — выпуск kit 5.0.0: версии, README, обзор, отправка и установка; этап закрыт (Т-13)

## Общие ограничения

- Текст для пользователя и для Claude - по-русски; в новых текстах без длинного тире (дефис с пробелами), кроме форматов kit; существующие строки ради тире не переписывать. UTF-8 без BOM, LF. Только встроенные модули Node.
- Репозиторий публичный: только обезличенно; перед закрытием шага - `node tools/kit-denylist.js tree`.
- Поведение обычных kit-проектов (без «Система Мэтта: да») не меняется, кроме новой строки о скиллах и предложения убрать строку «Система Мэтта» в `/kit:project-init`.
- Не трогать: историю (`.kit/progress.md` кроме блоков `/kit:step-done`, `.kit/journal/`, `.kit/archive/`), `templates/CLAUDE.md` кроме Мэтта, `kit-step.js`, aspro (`plugins/aspro/`) кроме тестов с упоминанием Мэтта.
- Предел: худший случай `additionalContext` хука старта - не больше 9 000 символов; не влезает - сократить строку, предел не поднимать.
- Без `cd` в Bash, команды - из корня проекта. Полный `npm test` - из Bash (Git Bash), timeout 600000.
- Перед закрытием шага: `npm test`, `claude plugin validate plugins/kit --strict`, `claude plugin validate . --strict`.

## На что смотреть при ревью

1. Проект со строкой «Система Мэтта: да» после 5.0.0: хук старта выводит правила superpowers и оркестратора, о Мэтте молчит, не падает (56.2).
2. Сессия в worktree приложения (`.claude/worktrees/<имя>`): `guard-bash.js` и `prod-sync.js` находят основную папку, как раньше - `projectRoot` из нового места (56.2).
3. Проект с «PhpStorm Always» и без Мэтта: `guard-bash.js` пропускает `git branch`/`git worktree add`, как до этапа (проверок git там не было), строка `RULE_SP_ALWAYS` на месте (56.2).
4. `hooks.json` после удаления записи `guard-matt.js` - валидный JSON, `validate --strict` проходит, оставшиеся хуки на месте (56.2).
5. `/kit:project-init` в проекте со строкой «Система Мэтта: нет» - одна правка «убрать строку», без вопросов о Мэтте; ответ «оставить» ничего не ломает (56.2).

---

## 56.1 - спек и план этапа 56

Сделано (коммит 9c2907a). 56.1а: главный чат переписал спек и план под расширенный объём; `/kit:step-done` - STEP `56.1а`, DOCS - те же файлы с новым описанием, DECISIONS - удаление Мэтта и один этап 5.0.0, NEXT - `56.2`; название этапа в журнале - вручную. Затем задание чату этапа.

## 56.2 - kit без системы Мэтта и строка старта о сверке со скиллами

**Файлы:** удалить `plugins/kit/skills/matt/`, `plugins/kit/scripts/matt-skill.js`, `plugins/kit/scripts/guard-matt.js`, `plugins/kit/scripts/lib/matt.js`, `tests/matt.test.js`, `tests/guard-matt*.test.js`; править `plugins/kit/hooks/hooks.json`, `plugins/kit/scripts/session-start.js`, `plugins/kit/scripts/guard-bash.js`, `plugins/kit/scripts/prod-sync.js`, `plugins/kit/scripts/lib/project.js`, `plugins/kit/skills/project-init/SKILL.md`, `plugins/kit/skills/project-init/templates/CLAUDE.md`, `plugins/kit/skills/project-init/templates/spec.md` (уже), `plugins/kit/skills/step-done/reference/stage-chat.md`, `tests/session-start.test.js`, `tests/guard-bash.test.js`, `tests/content.test.js`, `tests/templates.test.js`, другие тесты с упоминанием Мэтта.

В рабочей папке уже лежит незакоммиченная работа по сверке (`session-start.js`: `skillsRule`, `templates/spec.md`, 5 тестов «скиллы проекта (56.2)» и тест `spec.md`). Её не откатывать - удаление Мэтта идёт поверх.

1. Тесты:
   - `projectRoot` в `lib/project.js`: `<p>/.claude/worktrees/x` -> `<p>`, обычная папка - без изменений (перенести из `matt.test.js`, если там есть);
   - `session-start.test.js`: убрать тесты Мэтта и «скиллы проекта (56.2): проект Мэтта со скиллами»; тест худшего случая Мэтта (`47.8д`) заменить тестом худшего случая обычного проекта по Т-3 спека (Always из worktree и «Claude по SSH» с автозаливкой из worktree, «Режим: bitrix», `.claude/skills/bitrix-framework/SKILL.md`, строка скиллов на месте, не больше 9 000); новый тест - «Система Мэтта: да» в параметрах: правила superpowers есть, слова «Мэтт» в выводе нет (ревью, п. 1);
   - `guard-bash.test.js`: убрать тесты проверок git проекта Мэтта; тест - Always без Мэтта, `git worktree add` не запрещается (ревью, п. 3);
   - `content.test.js`, `templates.test.js`: строки о Мэтте убрать; проверить, что в `project-init/SKILL.md` и `templates/CLAUDE.md` нет «Система Мэтта» как вопроса и параметра, а предложение убрать строку «Система Мэтта» есть.
2. Удалить файлы Т-5; запись `guard-matt.js` из `hooks.json`.
3. `projectRoot` -> `lib/project.js` (экспорт), импорты в `guard-bash.js` и `prod-sync.js`.
4. `session-start.js` по Т-7: без `require('./lib/matt')`, правил и напоминаний Мэтта; `superpowersRule` - всегда; `orchestratorRules` - без `isMattProject`; `skillsRule` - текст по Т-1 (без «тикетах»), вызов после правил superpowers.
5. `guard-bash.js` по Т-8: без `checkGit` и всего, что нужно только ему (если функция или константа больше нигде не используется - удалить); `main` - `checkCommand(cmd, shell)`.
6. `project-init/SKILL.md` и `templates/CLAUDE.md` по Т-9; `stage-chat.md` по Т-10.
7. Т-11: `grep -rniE "мэтт|mattpocock|isMattProject|/kit:matt" plugins tests` - пусто (кроме ложных совпадений); `node -e "JSON.parse(require('fs').readFileSync('plugins/kit/hooks/hooks.json','utf8'))"` - без ошибки.
8. `npm test` - зелёный; оба `validate --strict`; `node tools/kit-denylist.js tree`.
9. `/kit:step-done` 56.2: SUMMARY - что удалено и что добавлено; в CHECK - длины худшего случая.

## 56.3 - выпуск kit 5.0.0: версии, README, обзор, отправка и установка; этап закрыт

**Файлы:** `plugins/kit/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `README.md`, `.kit/work/overview/build/*`, собранные `.kit/work/overview/overview.md`, `overview.html`, `img/*.svg` (если меняются).

1. Версия 5.0.0 в `plugin.json` и в записи kit в `marketplace.json`.
2. README по Т-13: убрать раздел о системе Мэтта и строки в таблицах; раздел «Переход на 5.0» (что убрано; строка «Система Мэтта» в проекте - `/kit:project-init` предложит убрать; при «да» - superpowers и `mattpocock-skills` проекта решает пользователь); пункт о сверке со скиллами в «Superpowers в kit-проекте»; пример «Версия kit» - 5.0.0.
3. Обзор: правки в `.kit/work/overview/build/` (Мэтт - убрать, сверка со скиллами - добавить в правила старта, версия 5.0.0), затем `node .kit/work/overview/build/build.js`; собранные файлы руками не править.
4. `npm test`, оба `validate --strict`, `node tools/kit-denylist.js tree`.
5. `/kit:step-done` шага 56.3 - он же закрывает этап (`reference/stage-close.md`: сверка со спеком, спек и план - в `archive/`, перенос этапа).
6. После коммита - с согласия пользователя: `git push origin master`, `claude plugin marketplace update claude-kit`, `claude plugin update kit@claude-kit`.
7. Отчёт главному чату: шаги ✅ и как проверено; напоминание - «Версия kit» в `.claude/CLAUDE.md` этого репозитория поднять до 5.0.0 (правит главный чат).
