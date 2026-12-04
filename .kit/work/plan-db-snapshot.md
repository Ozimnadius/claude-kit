# План - снимок базы Битрикса в git (этап 54)

> Задача = шаг kit 54.N; после каждой - `/kit:step-done` (просмотр изменений пользователем и один коммит), superpowers сам не коммитит. Строки чек-листа отмечает закрытие шага.
>
> Исполнение (правило kit 4.0): 54.1 закрывает главный чат; 54.2-54.5 проходит чат этапа (запуск из главного по `skills/step-done/reference/stage-chat.md`); после каждого шага - остановка на проверку пользователем. Правку «Версия kit» в `.claude/CLAUDE.md` этого репозитория после установки 4.2.0 делает главный чат.

**Цель:** структура и настройки базы сайта на Битриксе лежат текстом в `.kit/db/` проекта и обновляются командой `/kit:db`, шагом, который менял базу, и синхронизацией с продом.

**Устройство:** PHP-скрипт `db-snapshot.php` читает базу по SSH (через `remote-php.js`) и печатает один JSON между метками; node-скрипт `db-snapshot.js` раскладывает его по файлам (сортировка, маскировка, отсев шума), сравнивает с прежним снимком, пишет и по `--commit` коммитит через `kit-commit.js`. Скиллы `db` (новый), `step-done`, `sync` вызывают скрипт.

**Стек:** node без зависимостей, PHP 7.2+ с ядром Битрикса, тесты `node --test` с заглушкой SSH (`tests/fake-ssh.js`, `FAKE_SSH_OUT`).

**Спек:** `.kit/work/spec-db-snapshot.md` (Т-1...Т-13, согласован 2026-12-04).

## Чек-лист

- [x] 54.1 — спек и план этапа 54
- [x] 54.2 — скрипт снимка: db-snapshot.php и db-snapshot.js (Т-1...Т-8)
- [x] 54.3 — живая проверка снимка на сайте пользователя, доводка шума (Т-4, Т-7)
- [ ] 54.4 — команда /kit:db, снимок в шаге и синхронизации, снимок не уезжает на сервер (Т-9...Т-12)
- [ ] 54.5 — выпуск kit 4.2.0: версии, README, обзор, отправка и установка; этап закрыт (Т-13)

## Общие ограничения

- Текст для пользователя и для Claude - по-русски; в новых текстах без длинного тире (дефис с пробелами), кроме форматов kit (строки чек-листа, блоки `/kit:step-done`); существующие строки ради тире не переписывать. UTF-8 без BOM, LF.
- Репозиторий публичный: только обезличенно; проект живой проверки в журнале и коммитах - «сайт пользователя на Битриксе», без имени, домена и пути. Перед закрытием шага - `node tools/kit-denylist.js tree`.
- На сервере - только чтение: снимок ничего не пишет на сервер, файл на сервер не кладётся (код идёт на stdin `remote-php.js`).
- Не трогать: `prod-sync.js`, `lib/prod.js`, `kit-commit.js`, `remote-php.js` (только вызывать), `/kit:project-init`.
- Без `cd` в Bash (кроме подоболочки `( cd … && … )` в 54.3), команды - из корня репозитория. Полный `npm test` - из Bash, timeout 600000.
- Перед закрытием шага: `npm test`, `claude plugin validate plugins/kit --strict`, `claude plugin validate . --strict`.

## На что смотреть при ревью

1. Раздел снимка упал на сервере (модуль `sale` не установлен, ошибка API): в `errors` запись, сводка называет раздел, его файлы в `.kit/db/` остаются прежними, а не удаляются как исчезнувшие (тест в 54.2).
2. Перед JSON или после него посторонний вывод (notice PHP, `echo` в `init.php`): JSON берётся между метками `KIT-DB-JSON-BEGIN` и `KIT-DB-JSON-END`; меток нет или JSON битый - код 4, `.kit/db/` не тронута (тест в 54.2).
3. Код сущности с символами, недопустимыми в имени файла Windows, пустой или совпадающий с другим без учёта регистра (`Catalog` и `catalog`): разные файлы `<имя>-id-<ID>`, повтор даёт те же имена (тест в 54.2).
4. Первый запуск, `.kit/db/` нет: папка создаётся, все файлы - «добавлены», с `--commit` - один коммит только с путями `.kit/db/` (тест в 54.2).
5. Сайт в windows-1251: JSON приходит только ASCII (`\uXXXX`), русские названия в файлах - нормальный UTF-8 (тест в 54.2, живая проверка в 54.3).

---

## 54.1 - спек и план этапа 54

Главный чат: `/kit:step-done` - `STAGE: 54 — снимок базы Битрикса в git`; DOCS - `work/spec-db-snapshot.md`, `work/plan-db-snapshot.md` (`в работе, этап 54`); DECISIONS - подход «снимок структуры и настроек + страховочная копия + перенос по разнице снимков» (отвергнуты: миграции sprint.migration, только снимок, дампы в git, свой движок миграций); при шаге снимок - только если шаг менял базу (отвергнуты: при каждом шаге, только по команде); порядок - снимок этапом 54, копия и перенос этапом 55 (отвергнуто: одним этапом); решения агента - `.kit/db/` с JSON на сущность, маскировка в node, `/kit:db` включает снимок первым запуском, снимок после синхронизации - отдельным коммитом без просмотра; NEXT - `54.2`. Затем запуск чата этапа (`stage-chat.md`).

## 54.2 - скрипт снимка: db-snapshot.php и db-snapshot.js

**Файлы:**
- Создать: `plugins/kit/skills/server/scripts/db-snapshot.php`, `plugins/kit/scripts/db-snapshot.js`, `tests/db-snapshot.test.js`
- Изменить: `tests/console-scripts.test.js` (список библиотечных скриптов для `php -l`, строка 60)

**Интерфейсы:**
- Потребляет: `remote-php.js` (коды 0-4, `--timeout`), `kit-commit.js` (`-- <пути>`, сообщение на stdin, `--push <имя>`), `lib/params.js`, `lib/project.js`, `lib/atomic.js`, `secretFindings` из `secret-scan.js`.
- Даёт (для 54.4 и этапа 55): CLI `node db-snapshot.js [--out <папка>] [--commit] [--timeout сек]`; вывод - строки сводки, затем `Изменены файлы:` и по пути в кавычках на строку (или `нет`); экспорт `module.exports = { extractJson, layout, diffFiles, summarize, MARK_BEGIN, MARK_END }` при `require.main !== module`.
  - `extractJson(stdout: string) -> object | null` - текст между `KIT-DB-JSON-BEGIN\n` и `\nKIT-DB-JSON-END`, `JSON.parse`; нет меток или ошибка разбора - `null`.
  - `layout(snap: object) -> { files: Map<string, string>, keep: string[] }` - пути от папки снимка (`sites.json`, `iblock/<тип>/<имя>.json`…) и текст файла; `keep` - префиксы разделов из `snap.errors`.
  - `diffFiles(oldFiles: Map, newFiles: Map, keep: string[]) -> { added: string[], changed: string[], removed: string[] }` - пути под `keep` в `removed` не попадают.
  - `summarize(d, oldFiles: Map, newFiles: Map, errors: object) -> string[]`.

**Договор PHP → node (версия 1).** PHP печатает `KIT-DB-JSON-BEGIN`, перевод строки, JSON, перевод строки, `KIT-DB-JSON-END`. JSON: `{ "version": 1, "charset", "sites", "iblockTypes", "iblocks", "hlblocks", "userFields", "options", "mail": { "types", "messages" }, "agents", "groups", "sale": { "priceTypes", "currencies", "statuses", "personTypes", "orderProps", "deliveries", "paySystems" }, "errors": { "<раздел>": "<текст>" } }`. Строки - как отдаёт API Битрикса (ключи заглавными); у инфоблока - `FIELDS` (`CIBlock::GetFields`), `RIGHTS` (`CIBlock::GetGroupPermissions`), `PROPERTIES` с `ENUMS`; у пользовательского поля - `ENUMS`; `options` - `{ MODULE_ID, SITE_ID, NAME, VALUE }`. Раздел `sale` - только при установленных `sale` и `catalog`, иначе ключа нет и ошибки нет.

**Раскладка в `layout`** (префиксы разделов для `keep` - в скобках):
- `sites.json` (`sites`); `iblock/types.json` и `iblock/<IBLOCK_TYPE_ID>/<имя>.json` (`iblockTypes`, `iblocks` - оба `iblock/`); `hlblock/<NAME>.json` (`hlblock/`); `userfields/<ENTITY_ID>.json` (`userfields/`); `options/<MODULE_ID>.json` - объект `{ "<SITE_ID или пусто>": { "<NAME>": VALUE } }` (`options/`); `mail/<EVENT_NAME>.json` - `{ types, messages }` (`mail/`); `agents.json`; `groups.json`; `sale/<ключ>.json` (`sale/`).
- Имя файла: `CODE` (у HL - `NAME`, у почты - `EVENT_NAME`), символы кроме `[A-Za-z0-9._-]` - на `_`; пусто - `id-<ID>`; совпадение в папке без учёта регистра - у всех совпавших `<имя>-id-<ID>`.
- Отсев шума: ключи `TIMESTAMP_X`, `LAST_EXEC`, `NEXT_EXEC`, `DATE_CHECK`, `RUNNING`, `RETRY_COUNT`, `ELEMENT_CNT` - удаляются на любой глубине; настройки с `NAME`, начинающимся с `~`, и из списка `NOISY_OPTIONS` (в начале - пустой, пополняется в 54.3) - не входят.
- Маскировка: `VALUE` настройки - `***`, если `NAME` подходит под `/pass|secret|token|key|api|private|salt|hash|sign|cert|auth/i` или есть в `SECRET_OPTIONS` (`main:server_uniq_id`), или `secretFindings` находит секрет в строке `NAME=VALUE`.
- Порядок: ключи объектов - по алфавиту на любой глубине; массивы объектов - по `CODE ?? FIELD_NAME ?? XML_ID ?? EVENT_NAME ?? NAME ?? ''` (сравнение строк `<`), затем по числовому `ID`. Текст - `JSON.stringify(x, null, 2) + '\n'`.

Шаги:

1. `tests/db-snapshot.test.js` - тесты (фикстура `snap()` - небольшой JSON: сайт `s1`, тип `catalog`, инфоблок `clothes` со свойствами `WARRANTY` и `COLOR` (список, два значения), HL `Brands`, поле `UF_ICON` у `HLBLOCK_1`, настройки `main: site_name`, `main: ~update_check`, `main: smtp_password`, `sale: api_key`, агент, группа). Через CLI - проект `makeProject` с параметрами `Режим: bitrix`, `SSH прод: host:/var/www/site`, `KIT_SSH` - `fake-ssh.js`, `FAKE_SSH_OUT` - вывод с метками:
   - `раскладка: файлы по разделам` - есть `.kit/db/sites.json`, `iblock/catalog/clothes.json`, `hlblock/Brands.json`, `userfields/HLBLOCK_1.json`, `options/main.json`; в `options/main.json` нет `~update_check`, `smtp_password` - `"***"`, `site_name` - как есть; в `options/sale.json` `api_key` - `"***"`.
   - `повтор без изменений` - второй запуск: код 0, `Изменены файлы:` и `нет`, файлы побайтно те же.
   - `исчезнувшая сущность удаляется` - второй снимок без инфоблока `clothes`: файла `iblock/catalog/clothes.json` нет, путь - в «Изменены файлы».
   - `упавший раздел не удаляет свои файлы` - `errors: { sale: 'модуль не установлен' }`, ключа `sale` нет: `sale/*.json` прежнего снимка на месте, сводка содержит `sale`.
   - `посторонний вывод вокруг меток` - `Notice: x\n` перед меткой: код 0; вывод без меток - код 4, `.kit/db/` не создана.
   - `имена файлов` - коды `a:b`, пусто (`ID` 7), `Catalog` и `catalog` (`ID` 3 и 4): `a_b.json`, `id-7.json`, `Catalog-id-3.json`, `catalog-id-4.json`.
   - `русские названия из \u` - `NAME` как `"Кат"` в JSON: в файле `"Кат"` (UTF-8).
   - `коды` - `Режим: общий` - 2; нет `SSH прод` - 2; хост `down` - 3; `--out` вместе с `--commit` - 4.
   - `--out не трогает проект` - файлы в `--out`, `.kit/db/` нет.
   - `--commit` (проект - `gitRepo`) - первый запуск: один новый коммит, в нём только пути `.kit/db/`, заголовок начинается с `БД прода: снимок - `, `assert.doesNotMatch(title, /^(Прод|Дев): изменения без kit /)`; второй запуск без изменений - нового коммита нет, строка `Снимок базы: без изменений`.
2. `node --test tests/db-snapshot.test.js` - падают (скрипта нет).
3. `db-snapshot.php`: шапка-комментарий как у `inventory.php`; разделы - замыкания в массиве `$sections = ['sites' => function () {…}, …]`, каждое в `try/catch (\Throwable $e)` → `errors[раздел]`; сайт не в UTF-8 (`!defined('BX_UTF') || !BX_UTF`) - строки через `\Bitrix\Main\Text\Encoding::convertEncoding($v, SITE_CHARSET, 'UTF-8')` рекурсивно; вывод - `json_encode($snap)` без `JSON_UNESCAPED_UNICODE`, между метками.
4. `db-snapshot.js`: разбор аргументов и коды по Т-6; параметры и сервер - как в `remote-php.js` (окружение, «Режим», `SSH прод`/`SSH дев`); запуск `remote-php.js` дочерним процессом с `--timeout` (по умолчанию 250) и путём к `db-snapshot.php`; код `remote-php.js` 1/2/3/4 - тот же код и его последняя строка; `extractJson` → `layout` → чтение прежних файлов папки снимка → `diffFiles` → запись изменённых через `lib/atomic.js`, удаление `removed` → вывод `summarize` и путей. `--commit`: пути есть - `kit-commit.js -- <пути>` с сообщением `БД прода: снимок - <первая строка сводки>` (при «Окружение: дев» - `БД дева`), тело - остальные строки сводки, `--push <имя>` при заданном «Удалённый репозиторий»; код `kit-commit.js` 0/4 - коммит есть (4 - строка «не отправлено»), иначе - его вывод и код 2.
5. `tests/console-scripts.test.js`, строка 60: `'db-snapshot.php'` в список - без `<?php` и `use`, `php -l`.
6. `npm test` - зелёный; оба `validate --strict`; `node tools/kit-denylist.js tree`.

## 54.3 - живая проверка снимка на сайте пользователя, доводка шума

**Файлы:** `plugins/kit/scripts/db-snapshot.js` (только `NOISY_OPTIONS`, `SECRET_OPTIONS`, отсев ключей - по находкам), при правках - `tests/db-snapshot.test.js`.

1. AskUserQuestion: на каком проекте проверить (сайт на Битриксе с заданным SSH; путь к папке - в «Другое»). Сервер только читается, в проект ничего не пишется.
2. `( cd "<папка проекта>" && node "<корень репозитория>/plugins/kit/scripts/db-snapshot.js" --out "<папка сессии>/db1" )`, Bash timeout 300000. Записать время и размер (`du -sh`), число файлов.
3. Через 5-10 минут - то же в `db2`; `diff -r db1 db2` - пусто. Есть разница - причина: настройка, которая меняется сама (в `NOISY_OPTIONS`), поле времени (в список ключей отсева) или неустойчивый порядок (исправить сортировку); повторить до пустой разницы.
4. Секреты: `grep -ril` по `db1` на `password|secret|token|api_key|BEGIN .*PRIVATE` - значения только `***`; просмотреть `options/*.json` крупных модулей глазами. Находка - в `SECRET_OPTIONS` или правило имени.
5. Есть сайт в windows-1251 - тот же прогон там: русские названия читаются (Т-7).
6. Правки списков - тест на одну найденную настройку (не на каждую); `npm test`, оба `validate --strict`, denylist.
7. В CHECK - время, размер, число файлов, итог `diff -r`, без имени проекта. Не уложилось в 250 с - стоп, сказать пользователю (вариант: `--timeout` больше или разделы порциями - решение пользователя).

## 54.4 - команда /kit:db, снимок в шаге и синхронизации, снимок не уезжает на сервер

**Файлы:**
- Создать: `plugins/kit/skills/db/SKILL.md`
- Изменить: `plugins/kit/scripts/kit-step.js` (раздел «Режим:», строки 165-167), `plugins/kit/scripts/lib/project.js` (`KIT_LOCAL`, строка 74), `plugins/kit/skills/step-done/SKILL.md` (п. 1), `plugins/kit/skills/sync/SKILL.md` (после таблицы кодов и «Не делать»), `plugins/kit/skills/server/SKILL.md` («Библиотека скриптов»)
- Тесты: `tests/content.test.js`, тест `kit-step.js` (ближайший существующий файл тестов подготовки), `tests/phpstorm-exclude.test.js` (около строки 128)

**Интерфейсы:** потребляет CLI и вывод `db-snapshot.js` из 54.2.

1. Тесты:
   - `kit-step.js`: в проекте есть `.kit/db/` - в выводе строка, начинающаяся с `база: снимок включён`; нет папки - строки нет.
   - `phpstorm-exclude.test.js`: при «Документы на сервере: да» `.kit/db` исключается, как `.kit/scripts`.
   - `content.test.js`: `skills/db/SKILL.md` содержит `db-snapshot.js --commit`, `timeout` `300000`, «только по SSH», «1С-Битрикс»; `step-done/SKILL.md` - `db-snapshot.js` и «шаг менял базу»; `sync/SKILL.md` - `db-snapshot.js --commit` и «снимок базы - только по SSH»; `server/SKILL.md` - `db-snapshot.php`.
2. Тесты падают.
3. `lib/project.js`: `KIT_LOCAL = ['scripts', 'visual', 'inbox.jsonl', 'prod.json', 'db']`, комментарий над ним - «снимок базы /kit:db».
4. `kit-step.js`, «Режим:»: при существующей папке `db` в папке документов - строка `база: снимок включён - шаг менял базу? node db-snapshot.js (без --commit), пути - в коммит`.
5. `skills/db/SKILL.md`: frontmatter `name: db`, `description` (снимок структуры и настроек базы сайта на 1С-Битрикс в git - `.kit/db/`; только по SSH; по просьбе - `/kit:db` или «сними базу»; без данных и секретов), `argument-hint` не нужен. Разделы: «Когда» (по просьбе; только «Режим: bitrix» и SSH сервера окружения; первый запуск включает снимок в проекте), «Запуск» (`node "${CLAUDE_PLUGIN_ROOT}/scripts/db-snapshot.js" --commit`, Bash timeout 300000, без `cd`), таблица кодов 0-4 (0 - передай сводку и хеш или «без изменений»; 1 - ошибка PHP показать; 2 - сказать почему, SSH - справка `project-init/reference/ssh.md`; 3 - «Повторить» / «Отложить»; 4 - показать вывод), «Не делать» (не писать в `.kit/db/` руками, не коммитить снимок в обход скрипта).
6. `step-done/SKILL.md`, п. 1 - пункт: строка `база: снимок включён` в подготовке и шаг менял базу Битрикса (изменяющий код через `/kit:server`, правки в админке во время шага) - до журнала `node "${CLAUDE_PLUGIN_ROOT}/scripts/db-snapshot.js"` (без `--commit`, Bash timeout 300000); «Изменены файлы» - в пути коммита, сводка - в CHECK или NOTES; шаг базу не менял - не запускать; код 2 или 3 - шаг закрывается без снимка, строка в NOTES.
7. `sync/SKILL.md`: после кода 0 (не `--check`, не worktree) и при папке `.kit/db/` - `node "${CLAUDE_PLUGIN_ROOT}/scripts/db-snapshot.js" --commit` (timeout 300000), его итог - строкой после итога синхронизации; синхронизация была без SSH - строка «снимок базы - только по SSH», скрипт не запускать. В «Не делать» уточнить: коммит синхронизации делает `prod-sync.js`, коммит снимка - `db-snapshot.js`.
8. `server/SKILL.md`, «Библиотека скриптов»: `db-snapshot.php` - структура и настройки базы одним JSON для `db-snapshot.js` (`/kit:db`); только чтение; вручную не запускать.
9. `npm test`, оба `validate --strict`, denylist.

## 54.5 - выпуск kit 4.2.0: версии, README, обзор, отправка и установка; этап закрыт

**Файлы:** `plugins/kit/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `README.md`, `.kit/work/overview/build/*` и собранный обзор.

1. Версия 4.2.0 в обоих манифестах.
2. README: строка `/kit:db` в таблице команд (кто вызывает: вы командой или словами, шаг и синхронизация - сами при включённом снимке; что делает); раздел «Снимок базы» - что входит и не входит (без данных, секреты - `***`), когда снимается, как включить (первый `/kit:db`), только Битрикс и SSH, лежит в `.kit/db/` и на сервер не уезжает; абзац «Выпуск 4.2.0 (этап 54)» рядом с 4.1.0.
3. Обзор: правки в `.kit/work/overview/build/` (команда `/kit:db`, скрипт `db-snapshot.js`), затем `node .kit/work/overview/build/build.js`.
4. `npm test`, оба `validate --strict`, `node tools/kit-denylist.js tree`.
5. `/kit:step-done` шага 54.5 - он же закрывает этап (`reference/stage-close.md`: сверка со спеком, спек и план - в `archive/`, перенос этапа); NEXT - `—`, в BLOCKERS - этап 55 (копия таблиц, восстановление, перенос с дева на прод по разнице снимков) ждёт решения пользователя.
6. После коммита - с согласия пользователя: `git push origin master`, `claude plugin marketplace update claude-kit`, `claude plugin update kit@claude-kit`.
7. Отчёт главному чату: шаги ✅ и как проверено; напоминание - «Версия kit» в `.claude/CLAUDE.md` этого репозитория поднять до 4.2.0 (правит главный чат).
