# План - число скиллов Битрикса не записано в тексты kit (этап 57)

> Задача = шаг kit 57.N; после каждой - `/kit:step-done` (просмотр изменений пользователем и один коммит), superpowers сам не коммитит. Строки чек-листа отмечает закрытие шага.
>
> Исполнение: этап небольшой - по решению пользователя (2026-12-04) все шаги проходит главный чат, без отдельного чата этапа; после каждого шага - остановка на проверку. Спека нет: задача целиком описана здесь.

**Цель:** в README и `/kit:project-init` не записано число скиллов Битрикса («46 скиллов»). Источники обновляются раз в месяц (2026-12-02 добавлен `bitrix-visualeditor`, стало 47), число устаревает; `bitrix-skills.js` и так ставит всё, что есть в папке `skills/` обоих репозиториев.

**Найдено при проверке (2026-12-04):** установка исправна - прогон `bitrix-skills.js` на пустой папке поставил 47 скиллов (45 из bxmaximum/bitrix-framework-skills без 6 `bitrix24-*`, 2 из bitrix-tools/best-practice); устройство репозиториев не менялось. В проектах пользователя скиллы старше: в большинстве нет `bitrix-visualeditor`, в одном старом не хватает 11. Проекты обновляются повторным `/kit:project-init` - в этот этап не входит (решение пользователя).

**Устройство:** правка текста `plugins/kit/skills/project-init/SKILL.md` (раздел 2, вопрос о скиллах; п. 4.6) и `README.md`; проверка в `tests/content.test.js`; выпуск 5.0.1.

## Чек-лист

- [x] 57.1 — план этапа 57
- [x] 57.2 — число скиллов убрано из project-init и README
- [x] 57.3 — выпуск kit 5.0.1: версии, README, отправка и установка; этап закрыт

## Общие ограничения

- Текст по-русски; в новых текстах без длинного тире (дефис с пробелами); существующие строки ради тире не переписывать. UTF-8 без BOM, LF.
- Репозиторий публичный: без имён проектов пользователя; перед закрытием шага - `node tools/kit-denylist.js tree`.
- Не трогать: `bitrix-skills.js` (работает верно), обзор `work/overview/` (патч-выпуск), проекты пользователя.
- Перед закрытием шага: `npm test`, `claude plugin validate plugins/kit --strict`, `claude plugin validate . --strict`.

---

## 57.1 - план этапа 57

Главный чат: `/kit:step-done` - `STAGE: 57 — число скиллов Битрикса не записано в тексты kit`; DOCS - `work/plan-skills-count.md` (`в работе, этап 57`); DECISIONS - число не писать, а описывать набор (репозитории и что исключено); проекты пользователя этим этапом не обновлять; этап целиком в главном чате; NEXT - `57.2`.

## 57.2 - число скиллов убрано из project-init и README

**Файлы:** `plugins/kit/skills/project-init/SKILL.md`, `README.md`, `tests/content.test.js`.

1. `tests/content.test.js`, тест «скиллы Битрикса: project-init ставит их bitrix-skills.js…»: проверка, что в `project-init/SKILL.md` и `README.md` нет числа скиллов (регулярное выражение `/\d+ скиллов/`).
2. `node --test tests/content.test.js` - новая проверка падает.
3. `SKILL.md`, раздел 2, вопрос «Ставить скиллы Битрикса?»: «46 скиллов (… )» заменить на «все скиллы из bxmaximum/bitrix-framework-skills без `bitrix24-*` и из bitrix-tools/best-practice»; остальное в строке не менять.
4. `SKILL.md`, п. 4.6: «…и bitrix-tools/best-practice, 46 скиллов.» - без числа: «…и bitrix-tools/best-practice - всё, что в них есть на момент запуска.»
5. `README.md`, абзац о скиллах Битрикса: «: 46 скиллов (ORM, …)» - «: весь набор, что в них есть на момент запуска (ORM, …)».
6. `npm test` - зелёный; оба `validate --strict`; `node tools/kit-denylist.js tree`.

## 57.3 - выпуск kit 5.0.1: версии, README, отправка и установка; этап закрыт

**Файлы:** `plugins/kit/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `README.md`.

1. `version` 5.0.0 → 5.0.1 в `plugin.json` и в записи kit в `marketplace.json`.
2. `README.md`: абзац «Выпуск 5.0.1 (этап 57)» после абзаца о 5.0.0 - число скиллов Битрикса больше не пишется, набор ставится целиком; чтобы обновить скиллы в проекте - повторный `/kit:project-init`. Пример строки «Версия kit» - 5.0.1.
3. `npm test`, оба `validate --strict`, `node tools/kit-denylist.js tree`; сверка этапа (`stage-close.md`), перенос этапа, коммит.
4. С согласия пользователя: `git push origin master`, `claude plugin marketplace update claude-kit`, `claude plugin update kit@claude-kit`; затем «Версия kit: 5.0.1» в `.claude/CLAUDE.md` этого репозитория отдельным коммитом `57.3а`.
