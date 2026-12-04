'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { PLUGIN } = require('./helpers');

function frontmatter(file) {
  const src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n/.exec(src);
  assert.ok(m, 'нет frontmatter: ' + file);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (kv) fm[kv[1]] = kv[2].replace(/^"(.*)"$/, '$1');
  }
  return { fm, body: src.slice(m[0].length) };
}

test('frontmatter навыков и агентов: значение с «: » взято в кавычки — иначе это не простой скаляр YAML (К39)', () => {
  const files = [];
  for (const d of fs.readdirSync(path.join(PLUGIN, 'skills'))) {
    const f = path.join(PLUGIN, 'skills', d, 'SKILL.md');
    if (fs.existsSync(f)) files.push(f);
  }
  if (fs.existsSync(path.join(PLUGIN, 'agents'))) for (const a of fs.readdirSync(path.join(PLUGIN, 'agents'))) files.push(path.join(PLUGIN, 'agents', a));
  assert.ok(files.length >= 5, 'нашлось файлов: ' + files.length);
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const head = /^---\n([\s\S]*?)\n---\n/.exec(src);
    assert.ok(head, 'нет frontmatter: ' + file);
    for (const line of head[1].split('\n')) {
      const kv = /^([\w-]+):\s*(.*)$/.exec(line);
      if (!kv || /^["'[{|>]/.test(kv[2])) continue;
      assert.ok(!/:\s/.test(kv[2]), path.basename(path.dirname(file)) + '/' + path.basename(file) + ': ' + kv[1] + ' — значение с «: » без кавычек');
    }
  }
});

const skill = (name) => frontmatter(path.join(PLUGIN, 'skills', name, 'SKILL.md'));
// README без раздела «Переход на 3.0»: заметка о переходе называет удалённое (агента, команды) — это история, как журнал.
const readmeNow = () => fs.readFileSync(path.join(PLUGIN, '..', '..', 'README.md'), 'utf8').replace(/^## Переход на 3\.0\n[\s\S]*?(?=^## )/m, '');

test('коммит — скрипт kit-commit.js, агента git-keeper нет (К54, с 2.14.0)', () => {
  assert.ok(!fs.existsSync(path.join(PLUGIN, 'agents', 'git-keeper.md')), 'агент git-keeper удалён');
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(md|js|json|php)$/.test(e.name)) files.push(p);
  });
  walk(PLUGIN);
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const rel = path.relative(PLUGIN, f).replace(/\\/g, '/');
    assert.ok(!src.includes('kit:git-keeper'), rel + ': агента kit:git-keeper больше нет');
    assert.ok(!src.split('.claude/agents/git-keeper.md').join('').includes('git-keeper'), rel + ': упоминание git-keeper (кроме пути старой копии для уборки)');
  }
  const { body } = skill('project-init');
  for (const s of ['kit-commit.js', 'Проектные копии старых агентов kit', '`.claude/agents/docs-keeper.md`', '`.claude/agents/git-keeper.md`']) assert.ok(body.includes(s), s);
});

test('ссылки ${CLAUDE_PLUGIN_ROOT}/… в агентах и скиллах ведут на существующие файлы', () => {
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (p.endsWith('.md')) files.push(p);
  });
  for (const dir of ['agents', 'skills']) if (fs.existsSync(path.join(PLUGIN, dir))) walk(path.join(PLUGIN, dir));
  assert.ok(files.length >= 2);
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+)/g)) {
      const target = m[1].replace(/[.,)]+$/, '').replace(/\/$/, '');
      assert.ok(fs.existsSync(path.join(PLUGIN, target)), path.relative(PLUGIN, f) + ' → ' + target);
    }
  }
});

const ref = (name) => fs.readFileSync(path.join(PLUGIN, 'skills', 'step-done', 'reference', name), 'utf8');

test('step-done: ядро — kit-step.js → блоки → kit-journal.js → просмотр → kit-commit.js --inbox; не больше 14 КБ, ветки — в справках (3.0.0)', () => {
  const file = path.join(PLUGIN, 'skills', 'step-done', 'SKILL.md');
  assert.ok(fs.statSync(file).size <= 14336, 'ядро step-done — ' + fs.statSync(file).size + ' байт');
  const { fm, body } = skill('step-done');
  assert.equal(fm.name, 'step-done');
  assert.ok(fm.description.length > 40 && fm.description.includes('Claude по SSH'));
  assert.notEqual(fm['disable-model-invocation'], 'true', 'Claude вызывает сам');
  for (const s of ['scripts/kit-step.js"', "scripts/kit-journal.js\" <<'KIT_BLOCKS'", 'scripts/kit-commit.js" --inbox', "<<'KIT_MSG'", 'Co-Authored-By', '**Bash**',
    'reference/<имя>.md', 'reference/stage-close.md', 'reference/push.md', '/kit:project-init', 'Код 3', 'Код 4', '<CHECK дословно>',
    '«Коммитить»', '«Есть вопросы — оставлю комментарии»', '«Не коммитить пока»', 'mcp__ccd_view__show_pane', '`uncommitted`', 'mcp__ccd_view__get_layout',
    'mcp__ccd_view__close_pane', 'Ctrl+Enter', '«Заменяет №N»', '«Решения агента на этом шаге (можно возразить)»', 'Правило: <что изменилось>',
    'описание выбранного варианта', '/kit:visual', '.kit/scripts/visual/pages.json', 'git -c core.quotepath=false']) {
    assert.ok(body.includes(s), s);
  }
  const order = ['## 1. Подготовка', '## 2. Блоки', '## 3. Журнал', '## 4. Просмотр', '## 5. Коммит', '## 6. Ответ пользователю'].map((t) => body.indexOf(t));
  assert.ok(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1])), 'порядок: подготовка → блоки → журнал → просмотр → коммит → ответ');
  for (const old of ['COMMITS', 'Коммит: сразу', '«Работает»', 'general-purpose', 'decision-inbox.js']) assert.ok(!body.includes(old), 'осталось: ' + old);
});

test('step-done: справки ssh.md, stage-close.md, push.md — порядок SSH, закрытие этапа, отправка (3.0.0)', () => {
  const ssh = ref('ssh.md');
  for (const s of ['scripts/ssh-deploy.js" --go', '«Залить на сервер»', '«Не заливать пока»', 'свежий сухой прогон', '«Повторить заливку» / «Остановиться»', 'повтор безопасен',
    '«Добавить в «Не выкладывать» (Рекомендую)» / «Остановиться»', '«В этот шаг (уедут на сервер и в коммит)» / «Остановиться — разберусь с ними»',
    'уезжает на сервер всё равно', '**Отказ от шага**', 'ssh-deploy.js" --go -- <пути>', 'DEPLOY Файлы:', 'scripts/ssh-deploy.js" --go --docs',
    'Уезжают `.claude/.htaccess` и `.kit/.htaccess` (первыми)', 'без `scripts`, снимков `visual`, `inbox.jsonl`, `prod.json`', 'нет `.kit/.htaccess`',
    '«Повторить заливку документов» (Рекомендую) / «Остановиться»', 'после проверки на сервере — коммит, а при заданном «Удалённом репозитории» — и отправка', 'browser_batch']) {
    assert.ok(ssh.includes(s), 'ssh.md: ' + s);
  }
  assert.ok(!ssh.includes('«Работает»'), 'ssh.md: без проверки руками пользователя («Код пишет: пользователь» удалён)');
  const sc = ref('stage-close.md');
  for (const s of ['`| Пункт | Шаги | Итог |`', '«В «Баги на потом» (Рекомендую)» / «На следующий этап» / «Не делаем — решением»', 'RECONCILE: ГГГГ-ММ-ДД | этап N | сверено с:',
    'не уверен — «частично» с пояснением', '«Все в archive/ (Рекомендую)»', '«Оставить в work/»', 'Move-Item -LiteralPath', '**оба** пути, старый и новый',
    'git увидит переименование', '(`постоянный` кандидатом не бывает)', '`git ls-files <старый путь>` пусто', 'scripts/journal-split.js" --stage <N>']) {
    assert.ok(sc.includes(s), 'stage-close.md: ' + s);
  }
  assert.ok(sc.indexOf('kit-journal.js') >= 0 && sc.indexOf('kit-journal.js') < sc.indexOf('journal-split.js" --stage'), 'перенос этапа — после записи журнала');
  const push = ref('push.md');
  for (const s of ['нет сети, входа или вышло время', 'на удалённом есть коммиты, которых здесь нет', 'в истории секреты', 'в истории запрещённые пути',
    '«Отправить как есть» / «Не отправлять»', '`--force`, `pull`, `rebase`', 'Git Credential Manager', 'коммит остаётся локально']) {
    assert.ok(push.includes(s), 'push.md: ' + s);
  }
});

test('step-done: справка stage-chat.md - запуск чата этапа главным чатом, шаблон задания с меткой, приёмка (51.8)', () => {
  const file = path.join(PLUGIN, 'skills', 'step-done', 'reference', 'stage-chat.md');
  assert.ok(fs.existsSync(file), 'справка есть');
  assert.ok(fs.statSync(file).size <= 6144, 'справка короткая: ' + fs.statSync(file).size + ' байт');
  const sc = ref('stage-chat.md');
  const { STAGE_CHAT_MARK } = require('../plugins/kit/scripts/session-start');
  // Шаблон задания - блоком, первая строка - метка чата этапа.
  assert.match(sc, new RegExp('```\\w*\\n' + STAGE_CHAT_MARK + ' этап N - <название>\\n'), 'шаблон начинается с метки');
  for (const s of ['mcp__ccd_session__start_session', 'select:mcp__ccd_session__start_session', '`initiation`', '`user_asked`', '`context`', '`fresh`',
    '`use_worktree` false', '`permission_mode`', '`title`', 'Этап N · <название>', '`prompt`', '`background`', '`model`', '`effort`', '`wake_when_done` true',
    'AskUserQuestion', 'модель', 'уровень рассуждений', '(Рекомендую)', '/kit:step-done', 'reference/stage-close.md', '.claude/CLAUDE.md',
    'SendMessage', 'git log', '«Сейчас»', '/kit:matt', '/kit:project-init', '.kit/']) {
    assert.ok(sc.includes(s), 'stage-chat.md: ' + s);
  }
  assert.ok(!sc.includes('—'), 'stage-chat.md: без длинного тире');
});

test('docs-keeper нет: ни агента, ни упоминаний в плагине, README и описании маркетплейса (3.0.0)', () => {
  assert.ok(!fs.existsSync(path.join(PLUGIN, 'agents', 'docs-keeper.md')), 'агент docs-keeper удалён');
  const hits = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') walk(p);
    } else if (/\.(md|js|json|php)$/.test(e.name) && fs.readFileSync(p, 'utf8').split('.claude/agents/docs-keeper.md').join('').includes('docs-keeper')) hits.push(path.relative(PLUGIN, p));
  });
  walk(PLUGIN);
  if (readmeNow().includes('docs-keeper')) hits.push('README.md');
  if (fs.readFileSync(path.join(PLUGIN, '..', '..', '.claude-plugin', 'marketplace.json'), 'utf8').includes('docs-keeper')) hits.push('.claude-plugin/marketplace.json');
  assert.deepEqual(hits, []);
});

test('report: отчёт заказчику простыми словами, период, без внутренних подробностей, дата — заметкой во входящие', () => {
  const { fm, body } = skill('report');
  assert.equal(fm.name, 'report');
  assert.ok(fm.description.length > 40);
  for (const s of ['«Отчёт заказчику: ГГГГ-ММ-ДД …»', 'с начала текущего этапа', 'git log --since=<дата> --format="%ad %s" --date=short', '«Залито на прод»',
    '«Кто: агент»', 'Внутренние решения о процессе и инструментах', '«Баги на потом» без `✅`', '**Не включай никогда:**', 'хеши коммитов, ID шагов, пути и имена файлов',
    'Раздел без пунктов не выводи', 'Нужно ваше «ок»', '**Без кухни разработки:**', '**От имени пользователя:**', '**Неформально, как коллеги между собой:**', '**Общими словами, без деталей:**', 'Из описаний шагов не бери', '**Журнал по частям**', '`journal/stages/stage-NN.md`', 'только по просьбе', 'decision-inbox.js" --note "Отчёт заказчику:',
    'по ID в начале заголовка', 'git log --format="%h %s"', 'при «Выкладка: PhpStorm Always» — шаги, закоммиченные в периоде']) {
    assert.ok(body.includes(s), s);
  }
  assert.doesNotMatch(body, /docs-keeper"|git commit|git add/, 'отчёт ничего не коммитит');
});

test('точка отсчёта заливки: в project-init и посреди проекта — после сверки ssh-deploy.js --md5 (этап 32, с 3.2.0)', () => {
  const pi = skill('project-init').body;
  for (const s of ['**Точка отсчёта заливки**', 'scripts/ssh-deploy.js" --md5', '«Сервер новее — скачать отличающиеся и записать точку отсчёта»']) assert.ok(pi.includes(s), 'project-init: ' + s);
  const ssh = fs.readFileSync(path.join(PLUGIN, 'skills', 'step-done', 'reference', 'ssh.md'), 'utf8');
  for (const s of ['## Файлы взяты с сервера — точка отсчёта без заливки', 'scripts/ssh-deploy.js" --md5', '«Коммитить — точка отсчёта, без заливки»', 'раздел «Файлы взяты с сервера»']) {
    assert.ok(ssh.includes(s), 'step-done/reference/ssh.md: ' + s);
  }
});

test('«Документы на сервере» в режиме «Claude по SSH»: вопрос и первая заливка в project-init, шаблоны (этап 35)', () => {
  const pi = skill('project-init').body;
  for (const s of ['при «PhpStorm Always» и «Claude по SSH» — вопрос «Документы на сервере»', 'scripts/ssh-deploy.js" --go --docs --all', '**Документы на сервер**']) {
    assert.ok(pi.includes(s), 'project-init: ' + s);
  }
  const tpl = fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'templates', 'CLAUDE.md'), 'utf8');
  assert.ok(tpl.includes('| на сервер уезжают только документы: их заливает `/kit:step-done`'), 'шаблон CLAUDE.md: вариант для SSH');
  const dp = fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'templates', 'deploy-prod.md'), 'utf8');
  assert.ok(dp.includes('`ssh-deploy.js --docs`'), 'шаблон deploy-prod.md: вариант для SSH');
  assert.ok(dp.includes('| автозаливка PhpStorm везёт на сервер только документы'), 'шаблон deploy-prod.md: вариант для PhpStorm');
  // С 4.0.0 документы - в .kit: на сервер уезжает .kit без служебного, из .claude - CLAUDE.md и .htaccess.
  for (const t of [tpl, dp]) assert.ok(t.includes('`.kit/` (без `scripts`, снимков `visual`, `inbox.jsonl`, `prod.json`)'), 'шаблоны: что уезжает из .kit');
});

test('report: таблица «Залито» по окружению (этап 32)', () => {
  assert.ok(skill('report').body.includes('«Залито на дев»'));
});

test('/kit:why и /kit:deploy-list удалены: ни скиллов, ни скрипта, ни упоминаний в плагине и README (3.0.0)', () => {
  for (const p of ['skills/why', 'skills/deploy-list', 'scripts/deploy-list.js']) assert.ok(!fs.existsSync(path.join(PLUGIN, p)), 'осталось: ' + p);
  const hits = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') walk(p);
    } else if (/\.(md|js|json|php)$/.test(e.name) && /deploy-list|kit:why/.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(PLUGIN, p));
  });
  walk(PLUGIN);
  if (/deploy-list|kit:why/.test(readmeNow())) hits.push('README.md');
  assert.deepEqual(hits, []);
});

test('project-init: только командой, все шаги и шаблоны на месте', () => {
  const { fm, body } = skill('project-init');
  assert.equal(fm.name, 'project-init');
  assert.equal(fm['disable-model-invocation'], 'true');
  for (const s of ['AskUserQuestion', 'secret-scan.js', 'site-probe.js', 'check-closed.js', 'deployment.xml', 'watcherTasks.xml',
    'webServers.xml', '0.1: Исходники с прода (копия прода)', 'journal/decisions.md`, `journal/bugs.md`, `journal/reference.md` (журнал по частям', 'journal-split.js" --migrate', 'kit-commit.js', '/kit:step-done', 'core.autocrlf', 'core.quotepath',
    'Варианта «это не секрет» нет', '4.0', 'сам не коммить', 'не больше 4 вопросов', 'Grep с `-o` по `rootFolder=',
    '${CLAUDE_PLUGIN_ROOT}/scripts/phpstorm-exclude.js" --also', '${CLAUDE_PLUGIN_ROOT}/scripts/phpstorm-exclude.js" --check --also', 'Код 2 — `deployment.xml` не разобран',
    'File → Reload All from Disk', '`.idea`, `.git`, `.claude` и `.kit` исключаются всегда', '«Больше ничего»', 'сервера автозаливки',
    'это сервер окружения', 'норма — 404 «нет на сервере»',
    '4.5 Проверки выкладки — любой режим, если известен адрес сервера (прод, дев или адрес из п. 4.0)', 'Проверяй адрес сервера окружения',
    '### 4.7 Переезд на формат kit 4.0', '### 4.8 Закрыть шаг', 'git check-ignore -q .kit/progress.md', '`/.kit/visual/`, `/.kit/inbox.jsonl`, `/.kit/prod.json`',
    'git remote -v', '### 4.1а Удалённый репозиторий', 'git remote add origin <адрес>', 'Удалённый репозиторий: origin',
    'закрытым и **пустым**', 'с логином, паролем или токеном', 'Git Credential Manager', 'git remote set-url origin <адрес>',
    'git ls-remote --heads origin', 'он создан не пустым',
    'gh api user --jq .login', 'gh repo create <владелец>/<имя> --private', '«Создать закрытый на GitHub»', '«Свой адрес»',
    'gh auth login', '«Подключить существующий»', 'https://github.com/<владелец>/<имя>.git',
    'Журнал уже есть в любой раскладке', 'не переносить вовсе', 'документы на все этапы (спек, замечания) — `постоянный`', '`archive/…` — `готово, этап N (ГГГГ-ММ-ДД)`',
    '--dirs docs', '**до** переноса', 'Таблица «файл → куда»', 'записями `.claude`, `.kit`', 'show --stat -M HEAD', '`/kit:step-done` (п. 4.8)',
    'ssh-probe.js', 'reference/ssh.md', 'SSH прод', 'SSH дев', 'PHP на сервере', 'Host key verification failed', '«SSH нет»',
    'только строки `Host`, `HostName`, `User`', '[совпадает]', '/kit:server',
    'Grep `-i` по `^\\s*(Host|HostName|User)(\\s*=\\s*|\\s+)\\S`', 'строки целиком, без `-o`', 'шаблоны с `*`, `?`, `!` в варианты не брать',
    'решение пользователя важнее догадки', '«HostName совпал с доменом»', 'REMOTE HOST IDENTIFICATION HAS CHANGED', 'ssh-keygen -R',
    'Код 4 — хост недопустим', 'порт — только через `~/.ssh/config`', 'Код 1 — скрипт разведки не доработал',
    'в общем режиме выполнить на сервере негде']) {
    assert.ok(body.includes(s), s);
  }
  for (const line of body.split('\n').filter((l) => l.includes('~/.ssh/config'))) {
    assert.ok(!line.includes('с `-o`'), 'строки ~/.ssh/config — целиком, без -o: ' + line);
  }
  assert.ok(!body.includes('первая отправка будет отклонена'), 'непустой репозиторий на GitHub (ветка main) push не отклоняет — рядом появится master');
  const tpl = fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'templates', 'CLAUDE.md'), 'utf8');
  assert.ok(tpl.includes('| SSH нет — выполнить на сервере негде (`/kit:server` работает только по SSH; включить SSH — справка reference/ssh.md)'), 'шаблон: третий вариант «Работа на сервере»');
  assert.ok(tpl.includes('SSH нет — `/kit:server` работает через файл `kit-exec.php`'), 'шаблон: второй вариант — файл-канал');
  assert.doesNotMatch(tpl + body, /Командн|канал «консоль»|консоль — запасной/, 'консоли больше нет');
  for (const s of ['`^\\s*Include\\s+\\S`', 'вложенные `Include` — до глубины 2', 'файлы из `Include` — только ради этих строк',
    '5. «SSH нет»: режим bitrix с адресом', 'строка `/kit-exec.php` попадёт в `.gitignore`', 'Как включить SSH у хостинга']) {
    assert.ok(body.includes(s), s);
  }
  const q3 = /3\. Исключения деплоя[^\n]*/.exec(body)[0];
  assert.deepEqual(q3.split('. В тексте вопроса')[0].match(/«[^»]*»/g),['«`.gitignore`»', '«`local/modules`»', '«Больше ничего»'], 'варианты вопроса про исключения: ' + q3);
  const i47 = body.indexOf('#### Перенос `docs/` в `.kit`');
  assert.ok(i47 > 0, 'подраздел «Перенос docs/ в .kit» в п. 4.7');
  const steps = ['1. **Исключения.**', '2. **`.gitignore`.**', '3. **Старые копии на сервере.**', '4. **Таблица «файл → куда»**', '5. **Перенос**', '6. **Закрытие**'].map((t) => body.indexOf(t, i47));
  assert.ok(steps.every((v, i) => v > i47 && (i === 0 || v > steps[i - 1])), 'переезд: исключения → .gitignore → старые копии → таблица → перенос → закрытие');
  assert.ok(!body.includes('docs/.htaccess` и `.claude/.htaccess`'), 'docs/.htaccess — только при старой раскладке');
  for (const s of ['`autoUpload="Always"` / `myAutoUpload` = `ALWAYS`', 'Дальше — только при автозаливке (в любом режиме)',
    '| PhpStorm Always | `PhpStorm Always` |', '| Claude по SSH | `Claude по SSH` |',
    '| вручную списком файлов | `вручную` |']) {
    assert.ok(body.includes(s), s);
  }
  const pstorm = fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'reference', 'phpstorm.md'), 'utf8');
  for (const s of ['`.claude/worktrees`', '## Что исключать — хук `phpstorm-exclude.js`', 'Всегда: `.idea`, `.git`, `.claude`, `.kit`', 'File → Reload All from Disk', 'маски (`*.back*`)',
    'Tools → Deployment → Automatic Upload', '`.kit/.htaccess`']) {
    assert.ok(pstorm.includes(s), 'phpstorm.md: ' + s);
  }
  assert.match(fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'templates', 'CLAUDE.md'), 'utf8'), /- Не выкладывать: \{\{ИСКЛЮЧЕНИЯ — через запятую: всегда \.idea, \.git, \.claude, \.kit;/);
  for (const t of ['CLAUDE.md', 'progress.md', 'deploy-prod.md', 'gitignore-bitrix', 'gitignore-general', 'htaccess-deny']) {
    assert.ok(body.includes('`' + t + '`'), 'скилл не называет шаблон ' + t);
    assert.ok(fs.existsSync(path.join(PLUGIN, 'skills', 'project-init', 'templates', t)), 'нет шаблона ' + t);
  }
});

test('project-init: вопрос «Документы на сервере» — при автозаливке и «Claude по SSH», шаблон пишет ответ (К55, этап 35)', () => {
  const { body } = skill('project-init');
  for (const s of ['вопрос «Документы на сервере»', 'При «вручную» вопрос не задавай', 'Параметр «Документы на сервере» — ответ на вопрос «Документы на сервере»',
    'исключения `.claude` и `.kit` сменятся поимёнными', '[kit] Документы на сервер не уедут', 'при «Документы на сервере: да» — 403',
    'служебное `.kit` (`scripts`, `visual`, `inbox.jsonl`, `prod.json`) хук исключает поимённо']) { // Р-93 (48.12б): отметка синхронизации — тоже
    assert.ok(body.includes(s), s);
  }
  // Р-93 (48.12б): README — отметка синхронизации не в git и не на сервер
  assert.ok(readmeNow().includes('отметка `.kit/prod.json`'), 'README: отметка синхронизации');
  const tpl = fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'templates', 'CLAUDE.md'), 'utf8');
  assert.match(tpl, /^- Документы на сервере: \{\{да \| нет\}\}$/m);
  assert.ok(tpl.includes('| автозаливка везёт на сервер только документы'), 'шаблон: вариант строки про .claude и .kit при «да»');
});

test('project-init: выкладка — после SSH, варианты по окружению; автозаливка выключена на время настройки; этап 0 закрывается (этап 31)', () => {
  const { body } = skill('project-init');
  const at = (s, from = 0) => { const i = body.indexOf(s, from); assert.ok(i >= 0, 'нет: ' + s); return i; };
  // Первый вызов вопросов — без выкладки; вопрос «Выкладка» — после разведки SSH и до плана на согласие.
  const call1 = body.slice(at('Первый вызов'), at('Второй вызов'));
  assert.doesNotMatch(call1, /^\d\. Как файлы попадают/m, 'в первом вызове нет вопроса о выкладке: окружение ещё неизвестно');
  assert.ok(call1.includes('после SSH (раздел «Выкладка» ниже)'));
  const ssh = at('### SSH — после site-probe');
  const deploy = at('### Выкладка — после SSH');
  const plan = at('## 3. План на согласие');
  assert.ok(ssh < deploy && deploy < plan, 'порядок: SSH → выкладка → план на согласие');
  const sect = body.slice(deploy, plan);
  for (const s of ['«PhpStorm Always» / «Claude по SSH» / «вручную списком файлов»', '«Claude по SSH» — только если SSH-разведка']) {
    assert.ok(sect.includes(s), 'варианты выкладки: ' + s);
  }
  assert.ok(sect.indexOf('Как файлы попадают на сервер') < sect.indexOf('вопрос «Документы на сервере»'), '«Документы на сервере» — после ответа о выкладке');
  assert.ok(!body.includes('расходится с разведкой'), 'отдельного вопроса о расхождении нет — его снимает выключение автозаливки');
  // Автозаливка: выключить в начале п. 4.0 (до исключений), включить и залить нужное в п. 4.8 до /kit:step-done.
  const s40 = at('### 4.0');
  const off = at('Tools → Deployment → Automatic Upload', s40);
  assert.ok(off < at('1. Дописать исключения', s40), 'автозаливку выключают до исключений');
  assert.ok(body.slice(s40, at('### 4.1 ')).includes('File → Save All'));
  const s48 = at('### 4.8 Закрыть шаг');
  const on = body.slice(s48, at('`/kit:step-done`:', s48));
  for (const s of ['включает автозаливку', 'Upload to', '`.claude/.htaccess` и `.kit/.htaccess` - первыми', 'check-closed.js']) assert.ok(on.includes(s), 'п. 4.8: ' + s);
  // Этап 0 — только инициализация: шаг 0.2 закрывает его, следующий — этап 1.
  for (const s of ['STAGE `1 — ', '«1.1 — изучение задачи»']) assert.ok(body.slice(s48).includes(s), 'п. 4.8: ' + s);
  assert.ok(!body.includes('0.3 — изучение задачи'), 'рабочие шаги — не в этапе 0');
});

test('project-init: переезд на формат kit 4.0 — пункт плана на каждый признак, вопрос о скиллах Битрикса, без «Код пишет» и «Коммит» (этап 36, с 4.0.0)', () => {
  const { body } = skill('project-init');
  // Скиллы Битрикса — отдельный вопрос при каждом запуске (раздел 2), а не строка плана на согласие.
  const q = body.indexOf('«Ставить скиллы Битрикса?»');
  assert.ok(q > 0 && q < body.indexOf('## 3. План на согласие'), 'вопрос о скиллах — в разделе 2');
  for (const s of ['«Да (Рекомендую)»', '«Нет» — не ставить, уже поставленные не трогать', 'уже поставленные обновляются до последних']) {
    assert.ok(body.includes(s), s);
  }
  // Переезд: признаки — из правила хука; строка плана на признак; отказ — kit 4.0 шаги не закрывает.
  for (const s of ['переезд на формат kit 4.0', 'в старом формате (', 'kit 4.0 в проекте шаги не закрывает', 'journal-split.js" --migrate',
    'вставь столбец «Как проверено»', '`С kit 2.8 — с обоснованием:`', '**Окружение: дев+прод**', '**Выкладка: вручную; дев — PhpStorm Always**',
    'Строки «Код пишет» и «Коммит» — убрать по п. 4.3']) {
    assert.ok(body.includes(s), s);
  }
  assert.ok(!body.includes('«Перевести на части (Рекомендую)»'), 'журнал на части — пункт переезда, без отдельного вопроса');
  const s48 = body.slice(body.indexOf('### 4.8 Закрыть шаг'));
  assert.ok(s48.includes('переезд на kit 4.0'), 'п. 4.8: шаг переезда — в текущем этапе или новый этап «переезд на kit 4.0»');
  // Удалённые режимы: вопроса «кто пишет код» и параметра «Коммит» нет.
  assert.ok(!/Кто пишет код/.test(body), 'вопроса «Кто пишет код» нет');
  assert.ok(!body.includes('Параметр «Коммит» — `после просмотра`'), 'указаний о параметре «Коммит» нет');
});

test('project-init: раздел переезда .claude/docs → .kit вызывает kit-migrate.js --check и --go --id, заливка документов с --base, только в главном чате (с 4.0.0)', () => {
  const { fm, body } = skill('project-init');
  assert.ok(fm.description.includes('kit 4.0') && !fm.description.includes('kit 3.0'), 'описание: переезд на формат kit 4.0');
  const s47 = body.slice(body.indexOf('### 4.7 '), body.indexOf('### 4.8 '));
  assert.ok(s47.length > 0, 'п. 4.7 до п. 4.8');
  assert.match(s47, /^1\. \*\*журнал не в \.kit\*\*/m, 'признак «журнал не в .kit» - первый пункт переезда');
  const i = s47.indexOf('#### Перенос `.claude/docs` в `.kit`');
  const j = s47.indexOf('#### Перенос `docs/` в `.kit`');
  assert.ok(i > 0 && j > i, 'подразделы: перенос .claude/docs, затем перенос docs/');
  const sect = s47.slice(i, j);
  for (const s of ['только в главном чате', 'не в чате этапа', 'scripts/phpstorm-exclude.js" --check', 'scripts/check-closed.js" <адрес> --dirs .claude/docs',
    'scripts/kit-migrate.js" --check', 'scripts/kit-migrate.js" --go --id <ID шага>', '«коммит переезда <хеш>»', '«коммит до переезда <хеш>»',
    'остаётся незакоммиченной', 'scripts/ssh-deploy.js" --docs --go --base <коммит до переезда>', 'старые копии `.claude/docs`', '`commitOfStep`',
    'с согласия пользователя', 'Edit', 'SUMMARY', 'хеш его коммита', 'show --stat -M', 'в старом формате', 'чаты этапов, открытые до переезда',
    'reset', 'Код 3', 'Код 2']) {
    assert.ok(sect.includes(s), 'переезд .claude/docs: ' + s);
  }
  const steps = ['1. **Исключения.**', '2. **Старые копии на сервере.**', '3. **Проверка.**', '4. **Перенос.**', '5. **Пути в тексте правил.**',
    '6. **Документы на сервер.**', '7. **Закрытие.**'].map((t) => sect.indexOf(t));
  assert.ok(steps.every((v, k) => v > 0 && (k === 0 || v > steps[k - 1])), 'переезд: исключения → старые копии → --check → --go → пути в правилах → документы → закрытие');
  // Заливка с базой - сразу после --go, раньше закрытия шага.
  assert.ok(sect.indexOf('--base <коммит до переезда>') < sect.indexOf('7. **Закрытие.**'));
});

// С 4.0.0 одна раскладка: старые пути kit 3.x - только в переезде (kit-migrate.js, п. 4.7 project-init), в признаке старого
// формата (oldFormat), в удалении старых копий на сервере (OLD_DOCS в lib/deploy.js) и в комментариях скриптов об истории версий.
test('навыки, шаблоны и скрипты: нет .claude/docs, .claude/scripts, kit-inbox.jsonl, kit-prod.json вне kit-migrate.js, oldFormat, OLD_DOCS и раздела переезда project-init (с 4.0.0)', () => {
  const OLD = /\.claude\/docs|\.claude\/scripts|kit-inbox\.jsonl|kit-prod\.json/;
  const allowed = {
    'scripts/kit-migrate.js': () => true,
    'scripts/lib/journal.js': (l) => l.includes("['.claude/docs/progress.md', 'docs/progress.md']"), // oldFormat
    'scripts/lib/deploy.js': (l) => l.trim() === "const OLD_DOCS = '.claude/docs/';",
  };
  const hits = [];
  let scanned = 0;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'node_modules') walk(p);
      return;
    }
    const rel = path.relative(PLUGIN, p).replace(/\\/g, '/');
    const lines = fs.readFileSync(p, 'utf8').split('\n');
    scanned++;
    let skip = () => false;
    if (rel === 'skills/project-init/SKILL.md') { // п. 4.7 - переезд: старые пути - его предмет
      const a = lines.findIndex((l) => l.startsWith('### 4.7 '));
      const b = lines.findIndex((l) => l.startsWith('### 4.8 '));
      assert.ok(a > 0 && b > a, 'project-init: п. 4.7 до п. 4.8');
      skip = (k) => k > a && k < b;
    }
    lines.forEach((l, k) => {
      if (!OLD.test(l) || skip(k)) return;
      if (/\.js$/.test(rel) && /^\s*\/\//.test(l)) return; // комментарий об истории версий
      if (allowed[rel] && allowed[rel](l)) return;
      hits.push(rel + ':' + (k + 1));
    });
  });
  for (const dir of ['skills', 'scripts', 'hooks']) if (fs.existsSync(path.join(PLUGIN, dir))) walk(path.join(PLUGIN, dir));
  assert.ok(scanned > 50, 'файлов: ' + scanned);
  assert.deepEqual(hits, []);
});

test('project-init: один сервер на проект — окружение прод/дев, адрес и SSH одного сервера, «Claude по SSH» (этап 32)', () => {
  const { body } = skill('project-init');
  const call1 = body.slice(body.indexOf('Первый вызов'), body.indexOf('Второй вызов'));
  assert.ok(call1.includes('«Прод» / «Дев'), 'окружение — прод или дев');
  for (const old of ['PhpStorm Always только на дев', 'Третий вызов — адрес дева', 'заданы оба (прод и дев)', '«PhpStorm Always на прод»']) {
    assert.ok(!body.includes(old), 'осталась вилка «дев + прод»: ' + old);
  }
  for (const s of ['Адрес сервера (прода или дева — по окружению)', 'Третий вызов — удалённый репозиторий', '`Окружение: дев+прод`',
    '| Claude по SSH | `Claude по SSH` |', 'ssh-deploy.js', '«Claude по SSH» или «вручную», а в `deployment.xml` Always']) {
    assert.ok(body.includes(s), s);
  }
  const s48 = body.indexOf('### 4.8 Закрыть шаг');
  assert.ok(body.slice(s48).includes('Выбрано «вручную» или «Claude по SSH»'), 'п. 4.8: автозаливку не включать');
});

test('server: сначала SSH (BatchMode, remote-php, --timeout, коды), иначе файл kit-exec.php; правила изменений', () => {
  const { fm, body } = skill('server');
  assert.equal(fm.name, 'server');
  assert.notEqual(fm['disable-model-invocation'], 'true');
  assert.ok(fm.description.length > 40);
  for (const s of [
    'SSH прод', 'SSH дев', 'PHP на сервере', '-o BatchMode=yes -o ConnectTimeout=15', '${CLAUDE_PLUGIN_ROOT}/scripts/remote-php.js',
    '--bitrix', '--plain', '--timeout', 'под `timeout` сервера', 'Host key verification failed', 'accept-new', 'Permission denied (publickey)',
    'This account is currently not available', 'результат неизвестен', 'kit-backup', '`rm` по списку не использовать',
    'reference/ssh.md', 'Как включить SSH у хостинга', 'NOT_CHECK_PERMISSIONS', 'Одно согласие — одно действие', 'Окна подтверждения в браузере нет',
    'без `<?php`', 'без `use`', '$dryRun', 'AskUserQuestion', 'inventory.php', 'delete-list.php',
    'check-files.php', 'md5-check.js', '.kit/scripts/',
    'MSYS_NO_PATHCONV=1', "MSYS2_ARG_CONV_EXCL='*'", 'REMOTE HOST IDENTIFICATION HAS CHANGED', 'ssh-keygen -R',
    '`.settings_extra.php`', 'не `cat`', 'не править `sed -i`', 'обе команды (копия и правка)', '`~` не внутри папки сайта',
    '`$allowedMasks`', '`$backupDir`', "`$base = '/'`", "`'*.php.back*'`", 'не `\'*.back*\'`', 'Стоп-лист', 'стоп-лист не править',
    '«Копии — в …»', 'копии <папка>', 'Папки скрипт не удаляет', 'max_execution_time',
    // файл-канал
    'kit-exec.php', '${CLAUDE_PLUGIN_ROOT}/scripts/kit-exec.js', '$USER->IsAdmin()', 'kit: только для администратора', 'KIT-RUN', '?run=',
    'Открытие страницы = выполнение кода', 'открывай один раз и только после согласия пользователя', 'Только режим `bitrix` и заданный адрес сервера',
    'mcp__Claude_Browser__tabs_create', 'mcp__Claude_Browser__navigate', 'mcp__Claude_Browser__get_page_text', 'mcp__Claude_Browser__tabs_close',
    'войти администратором', 'пароли вводит только он', 'корень **основной** папки', 'Каждый запуск заменяет прежний', '/kit-exec.php', '.gitignore',
    'не добавляй ни в «Не выкладывать», ни в Excluded Paths', 'Deployment → Upload to…', 'PhpStorm → Remote Host', 'Удалить с сервера',
    'файл удаляешь ты, а не пользователь', 'unlink(__FILE__)', 'KIT-DELETED', 'KIT-DELETE-FAILED', 'Маркеры — латиницей', 'kit-exec.php удалён ✅',
    'с **другим** номером', 'код не выполнялся', 'Ошибка: … (строка N кода)', 'без строки `KIT-RUN`',
    // повтор страницы: только когда код точно не выполнялся; успех — не «неизвестно»; пустая страница для изменяющего кода — «неизвестно»
    'точно известно, что код не выполнялся', 'код выполнен: адрес больше не открывай', 'для изменяющего кода это «результат неизвестен»',
    // вход админом, заголовки, php -l обязателен, UTF-8, функции — до вызова, удаление на нескольких серверах
    '<адрес сайта>/bitrix/admin/', 'kit: headers already sent', 'без проверки файл не собирается', 'не в UTF-8', 'объявляй **до** вызова', 'удаляй последним',
    'по умолчанию 90', 'написанные до 2.4.0']) {
    assert.ok(body.includes(s), s);
  }
  assert.ok(!body.includes('foreground: true'), 'вкладку вперёд выводит tabs_select: параметр foreground есть только у tabs_create, а вход нужен уже после создания вкладки');
  assert.ok(!body.includes("'kit-exec.php удалён с сервера'"), 'маркеры удаления — латиницей: русский текст в коде на сайте в windows-1251 превращается в кракозябры');
  assert.ok(!body.includes('ни при каком результате'), 'правило повтора не должно противоречить повторам при 403/404');
  assert.ok(!body.includes('$allowedExt'), 'расширения заменены масками');
  assert.doesNotMatch(body, /консол|Командн|Chrome|BXCodeEditors|__FPHPSubmit|php_command_line|window\.confirm/, 'канала через Chrome и Командную PHP-строку больше нет');
  const i = ['### 3.1', '### 3.2', '### 3.3', '### 3.4'].map((h) => body.indexOf(h));
  assert.ok(i.every((v, k) => v > 0 && (k === 0 || v > i[k - 1])), 'файл-канал: собрать → доставить → открыть → завершить');
  assert.ok(body.indexOf('kit-exec.js') < body.indexOf('mcp__Claude_Browser__navigate'), 'сначала сборка, потом открытие страницы');
  assert.ok(!fs.existsSync(path.join(PLUGIN, 'skills', 'bitrix-console')), 'старая папка скилла удалена');
  const ref = fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'reference', 'ssh.md'), 'utf8');
  for (const s of ['ssh-keygen -t ed25519', 'authorized_keys', 'chmod 700', 'chmod 600', 'Доступ к shell', 'BatchMode=yes',
    'IdentityFile', '/opt/php74/bin/php', 'bitrix', 'Закрыть доступ', 'REMOTE HOST IDENTIFICATION HAS CHANGED', 'ssh-keygen -R',
    'Без доступа к shell ключ не класть', '## Как включить SSH у хостинга']) {
    assert.ok(ref.includes(s), 'ssh.md: ' + s);
  }
  assert.doesNotMatch(ref, /Командн|канал «консоль»/, 'ssh.md: консоли больше нет');
});

test('навык sync: name sync, описание — «только когда пользователь просит», без disable-model-invocation, argument-hint [--check]', () => {
  const { fm } = skill('sync');
  assert.equal(fm.name, 'sync');
  assert.notEqual(fm['disable-model-invocation'], 'true');
  assert.equal(fm['argument-hint'], '[--check]');
  assert.ok(fm.description.includes('Только когда пользователь просит'), 'описание: только по просьбе');
  assert.ok(fm.description.includes('сам не запускай'), 'описание: сам не запускай');
  assert.ok(fm.description.includes('/kit:sync') && fm.description.includes('синхронизируй с продом'), 'описание: команда и слова');
});

test('навык sync: prod-sync.js с timeout 300000, коды 0–4, флаги ответов (--watchers-ok, --big-ok, --delete-ok, --keep-deleted, --new-ok, --new-skip …) и варианты вопросов', () => {
  const { body } = skill('sync');
  for (const s of [
    '${CLAUDE_PLUGIN_ROOT}/scripts/prod-sync.js', '300000', '--check', '--watchers-ok', '--big-ok', '--ftp-done', '--abort', '--dirty-ok', '--delete-ok',
    'AskUserQuestion', 'спроси пользователя', 'Совместить вручную', 'Оставить нашу', 'Взять версию сервера', 'Не забирать папки',
    'Повторить', 'Отложить', 'Отменить', 'Скачал', 'Не буду скачивать', 'Скачаю всё равно', 'mcp__ccd_view__show_pane', 'diff_scope',
    '.gitignore', 'worktree', 'Мэтт', 'multiSelect', 'Совмещено', '--timeout 250', '«спроси пользователя:», «…по каждому:», «…одним AskUserQuestion:»',
    'с теми же флагами', '`<папка>/server/…`', '`<папка>/base/…`',
    // 48.11а: М-4 — при коде 0 важные строки перед итогом; Р-84 — автозаливка при откате
    'коммит синхронизации не отправлен', 'Выключил',
    // 48.12а: Р-90а — нет на сервере (и массово — «проверь SSH»), Р-90б — новый код; два ответа — флаги вместе
    '--keep-deleted', '--new-ok', '--new-skip', 'Удалить у нас', 'Оставить у нас', 'Забрать', 'Не забирать', 'проверь «SSH',
    // Р-91: флаг ответа с отпечатком списка — как есть; вариант «(Рекомендую)» — первым
    '--delete-ok=… --new-ok=…', 'отпечат', '(Рекомендую)',
  ]) assert.ok(body.includes(s), s);
  assert.ok(body.includes('`/kit:step-done` не нужен'), 'коммит делает скрипт, /kit:step-done не нужен — одной фразой');
  // флаги навыка — из списка флагов prod-sync.js (FLAGS и --timeout)
  const src = fs.readFileSync(path.join(PLUGIN, 'scripts', 'prod-sync.js'), 'utf8');
  const flags = /const FLAGS = \{([\s\S]*?)\};/.exec(src);
  assert.ok(flags, 'FLAGS в prod-sync.js');
  const known = new Set([...flags[1].matchAll(/'(--[a-z-]+)'/g)].map((m) => m[1]).concat('--timeout'));
  for (const f of ['--check', '--ftp-done', '--abort', '--watchers-ok', '--big-ok', '--dirty-ok', '--delete-ok', '--keep-deleted', '--new-ok', '--new-skip']) {
    assert.ok(known.has(f), 'FLAGS: ' + f);
  }
  for (const flag of body.replace('git diff --stat', '').replace(/db-snapshot\.js" --commit/g, '').match(/--[a-z]+(?:-[a-z]+)*/g)) assert.ok(known.has(flag), 'флаг вне списка prod-sync.js: ' + flag);
  for (const c of ['0', '1', '2', '3', '4']) assert.match(body, new RegExp('^\\| ' + c + ' \\|', 'm'), 'код ' + c);
  assert.ok(body.includes('/kit:project-init') && body.includes('/kit:step-done'), 'ссылки на соседние команды');
  assert.ok(Buffer.byteLength(body) <= 12288, 'навык короткий (до 12 КБ)');
});

test('visual: сценарий, коды, согласие на установку, вход пользователем, фон, NOTES; пример справки проходит проверку', () => {
  const { fm, body } = skill('visual');
  assert.equal(fm.name, 'visual');
  assert.notEqual(fm['disable-model-invocation'], 'true', 'Claude вызывает сам');
  assert.ok(fm.description.length > 40);
  for (const s of ['${CLAUDE_PLUGIN_ROOT}/scripts/visual.js', '.kit/scripts/visual/pages.json', '`.kit/visual/…`', '<папка снимков>/compare-', '${CLAUDE_PLUGIN_ROOT}/scripts/phpstorm-exclude.js', '%LOCALAPPDATA%\\kit\\visual\\deps',
    'deps', 'install', 'login', 'discover / catalog/ personal/', 'shoot before', 'check before', 'compare before after-', 'after-10.5a', '--only', '--no-setup', '--env дев',
    'AskUserQuestion', 'run_in_background', 'Пароли вводит только пользователь', '"unsafe": true', 'Excluded Paths', 'noise.json', 'report.html',
    'summary.json', 'Статусы и ошибки', 'через Read', '/kit:step-done', 'NOTES', 'не коммитить и не выкладывать', 'Git Bash', '`.idea` не править']) {
    assert.ok(body.includes(s), s);
  }
  for (const code of ['| 0 |', '| 1 |', '| 2 |', '| 3 |', '| 4 |', '| 5 |']) assert.ok(body.includes(code), 'код ' + code);
  const ref = fs.readFileSync(path.join(PLUGIN, 'skills', 'visual', 'reference', 'pages.md'), 'utf8');
  for (const s of ['clickAccept', 'fullPage', 'viewports', 'setup', 'teardown', 'unsafe', 'login', 'hide', 'mask', 'danger', 'COPY_ORDER', 'sessid']) {
    assert.ok(ref.includes(s), 'pages.md: ' + s);
  }
  const { validateConfig } = require('../plugins/kit/scripts/lib/visual/config');
  const example = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(ref)[1]);
  assert.deepEqual(validateConfig(example, 'bitrix').contexts.map((c) => c.name), ['guest', 'admin']);
});

test('в плагине и шаблонах нет старого имени bitrix-console', () => {
  const hits = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (fs.readFileSync(p, 'utf8').includes('bitrix-console')) hits.push(path.relative(PLUGIN, p));
    }
  };
  walk(PLUGIN);
  assert.deepEqual(hits, []);
});

test('в плагине нет канала через Командную PHP-строку и Claude in Chrome (удалён в 2.4.0)', () => {
  const hits = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/Командн\S*\s+(PHP-строк|строк\S*\s+PHP)|php_command_line|BXCodeEditors|__FPHPSubmit|claude-in-chrome|канал\s+«консоль»/i.test(fs.readFileSync(p, 'utf8'))) hits.push(path.relative(PLUGIN, p));
    }
  };
  walk(PLUGIN);
  assert.deepEqual(hits, []);
});

module.exports = { frontmatter, skill };

test('скиллы Битрикса: project-init ставит их bitrix-skills.js (п. 4.6, только bitrix), шаблон CLAUDE.md — правило пользоваться ими', () => {
  const read = (...p) => fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', ...p), 'utf8');
  const init = read('SKILL.md');
  assert.ok(fs.existsSync(path.join(PLUGIN, 'scripts', 'bitrix-skills.js')));
  for (const s of ['node "${CLAUDE_PLUGIN_ROOT}/scripts/bitrix-skills.js"', 'git check-ignore -q .claude/skills/bitrix-framework/SKILL.md',
    '`/.claude/skills/`', 'без `bitrix24-*`', '«Ставить скиллы Битрикса?»']) {
    assert.ok(init.includes(s), 'project-init: ' + s);
  }
  const tpl = read('templates', 'CLAUDE.md');
  assert.match(tpl, /Код на Битриксе — по скиллам в `\.claude\/skills\/`: начинай с `bitrix-framework`/);
  assert.match(tpl, /нет `\.claude\/skills\/bitrix-framework\/` \(например, после `git clone` на другом компьютере\) — поставь их через `\/kit:project-init`\. \| \(режим «общий» — строки нет\)\}\}/);
});

test('финальная проверка этапа 36: повторный project-init, перенос этапа после просмотра, отправка, ссылки и подсказки (36.8а)', () => {
  const sd = skill('step-done');
  const pi = skill('project-init').body;
  const ref = (name) => fs.readFileSync(path.join(PLUGIN, 'skills', 'step-done', 'reference', name), 'utf8');
  // I1: повторный запуск — шаг текущего этапа, этап 0 уже в journal/stages/.
  assert.ok(!pi.includes('следующий свободный ID этапа 0'), 'project-init: шаг повторного запуска — не в этапе 0');
  assert.ok(pi.includes('шаг запуска — очередной шаг текущего этапа'), 'project-init: шаг запуска — в текущем этапе');
  // I2: перенос этапа — после ответа «Коммитить», перед заливкой документов и коммитом.
  const sc = ref('stage-close.md');
  assert.match(sc, /## 3\. Перенос этапа\n\nПосле ответа «Коммитить»/);
  assert.ok(sd.body.includes('перенос этапа — `reference/stage-close.md`, п. 3'), 'ядро: перенос этапа перед коммитом');
  assert.ok(ref('ssh.md').includes('после переноса этапа'), 'ssh.md: документы — после переноса этапа');
  // I4: с --push — увеличенный таймаут команды Bash.
  assert.ok(sd.body.includes('`timeout` 600000'), 'ядро: с --push — timeout Bash 600000');
  // M2: ссылок на прежние пункты step-done и слова FILES нет; строки «Код пишет» и «Коммит» убираются и в проекте 3.0.
  for (const s of ['(п. 3в)', '(его п. 5а)', 'FILES']) assert.ok(!pi.includes(s), 'project-init: ' + s);
  assert.ok(!skill('visual').body.includes('FILES'), 'visual: FILES');
  assert.ok(pi.includes('Строки «Код пишет» и «Коммит» (с 3.0.0 параметров нет) — покажи и предложи убрать'), 'project-init п. 4.3: убрать строки и без старого формата');
  // M3: закрытие этапа — по NEXT; STAGE — только для ID не вида N.M.
  assert.ok(!sd.body.includes('передан `STAGE`, номер этапа'), 'ядро: STAGE сам по себе этап не закрывает');
  assert.ok(sd.body.includes('для ID не вида `N.M`') && sc.includes('для ID не вида `N.M`'), 'условие закрытия этапа уточнено');
  // M4: пути — из всех вызовов kit-journal.js.
  assert.ok(sd.body.includes('из всех вызовов `kit-journal.js`'), 'ядро: файлы из всех вызовов');
  // M7: подсказка аргумента команды.
  assert.equal(sd.fm['argument-hint'], '[ID шага]');
  assert.ok(fs.statSync(path.join(PLUGIN, 'skills', 'step-done', 'SKILL.md')).size <= 14336, 'ядро ≤ 14 КБ');
  // Порядок в README: архив этапа — до журнала.
  const row = fs.readFileSync(path.join(PLUGIN, '..', '..', 'README.md'), 'utf8').split('\n').find((l) => l.startsWith('| `/kit:step-done`'));
  assert.ok(row.indexOf('archive/') > 0 && row.indexOf('archive/') < row.indexOf('kit-journal.js'), 'README: архив этапа — до журнала: ' + row);
});

test('matt: ядро ≤ 12 КБ и справки tracker.md, autonomous.md — общая сессия, задание исполнителю, приёмка, режим без пользователя (47.8г)', () => {
  const dir = path.join(PLUGIN, 'skills', 'matt');
  const core = path.join(dir, 'SKILL.md');
  assert.ok(fs.statSync(core).size <= 12288, 'ядро matt — ' + fs.statSync(core).size + ' байт');
  const { fm, body } = skill('matt');
  assert.equal(fm.name, 'matt');
  assert.ok(!('disable-model-invocation' in fm), 'Claude вызывает сам — без disable-model-invocation');
  assert.ok(fm.description.length >= 80 && fm.description.length <= 200, 'описание — ' + fm.description.length + ' символов (Р-15: бюджет описаний)');
  const read = (f) => {
    const raw = fs.readFileSync(f);
    assert.ok(!(raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf), 'BOM: ' + path.basename(f));
    const s = raw.toString('utf8');
    assert.ok(!s.includes('\r'), 'CRLF: ' + path.basename(f));
    return s;
  };
  read(core);
  const tracker = read(path.join(dir, 'reference', 'tracker.md'));
  const auto = read(path.join(dir, 'reference', 'autonomous.md'));
  const edges = read(path.join(dir, 'reference', 'edges.md'));
  const all = body + '\n' + tracker + '\n' + auto + '\n' + edges;
  // 47.8г, раунд 1: нарезке тикеты можно; карточка без wake_when_done; background от 80; варианты прототипа на сайте;
  // файлы спека и нарезки; правки карты — до просмотра, после «Коммитить» — только resolved; навык — не wayfinder.
  for (const s of ['нарезке новые тикеты можно', '`own_initiative` без `wake_when_done`', 'от 80 символов', 'только если правки не уходят на прод сами',
    'git status --porcelain -uall` папок темы', 'До просмотра (раздел 4 `/kit:step-done`)', 'только `Status: resolved`', '`## Notes` карты, не `wayfinder`',
    'вызывать /kit:matt']) {
    assert.ok(body.includes(s), 'ядро, раунд 1: ' + s);
  }
  for (const s of ['`needs-*` — не во фронте', 'без вопроса и без «Готово:» — спроси пользователя', '`claimed`, `ready-for-human`, `resolved` — статусы kit',
    'До просмотра в `/kit:step-done`']) {
    assert.ok(tracker.includes(s), 'tracker.md, раунд 1: ' + s);
  }
  // Раунд 2: диапазон номеров ADR; -uall; «Залить на сервер» в порядке SSH; коммит первого принятого; нарезка публикует тикеты.
  for (const s of ['<NNNN>–<MMMM>', 'git status --porcelain -uall', 'не взятые тикеты карты']) assert.ok(body.includes(s), 'ядро, раунд 2: ' + s);
  for (const s of ['<NNNN>–<MMMM>', 'git status --porcelain -uall', '«Залить на сервер»', 'кроме нарезки', 'общая сессия (карта) или исполнитель нарезки']) {
    assert.ok(tracker.includes(s), 'tracker.md, раунд 2: ' + s);
  }
  assert.ok(edges.includes('${CLAUDE_PLUGIN_ROOT}/skills/matt/reference/autonomous.md'), 'edges.md: полный путь autonomous.md');
  assert.ok(auto.includes('первый тикет целиком при пользователе'), 'autonomous.md: Manual — первый тикет при пользователе');
  // Строки общего хода — в ядре (ядро самодостаточно, справки — по ссылке).
  for (const s of ['/kit:step-done', 'AskUserQuestion', 'mcp__ccd_session__start_session', '`fresh`', '`use_worktree`', 'scripts/matt-skill.js"',
    'implement-spec', '${CLAUDE_PLUGIN_ROOT}/skills/matt/reference/tracker.md', '${CLAUDE_PLUGIN_ROOT}/skills/matt/reference/autonomous.md',
    'mcp__ccd_session__mark_chapter', 'general-purpose', 'не fork', 'git status --porcelain', 'N.0а', '/setup-matt-pocock-skills',
    '<side-sessions-event>', '`own_initiative`', '`permission_mode`', 'до конца сессии', 'путями от корня проекта', '--inbox']) {
    assert.ok(body.includes(s), 'ядро: ' + s);
  }
  // Прежний список — в ядре или справках.
  for (const s of ['work/<тема>-build/', 'в работе, этап', 'Status: claimed', 'Status: ready-for-human', 'Status: resolved', '## Comments',
    'принят без просмотра', 'mattpocock-skills:code-review', 'PhpStorm Always', 'reference/ssh.md', 'git show --stat']) {
    assert.ok(all.includes(s), 'ядро или справки: ' + s);
  }
  // 47.8а: только в проекте Мэтта; исполнитель не закрывает шаг; поле session — в файле входящих.
  assert.match(body.trimStart(), /^# [^\n]+\n\n[^\n]*«Система Мэтта: да»[^\n]*не применяй/, 'первая строка тела — только при «Система Мэтта: да»');
  assert.ok(/^Нельзя: коммитить и вызывать \/kit:step-done;/m.test(body), 'исполнителю — без /kit:step-done');
  assert.ok(body.includes('полю `session` в `.kit/inbox.jsonl`: `--list` его не печатает'), 'где смотреть поле session');
  // Р-3: навыки только по команде — файлом, не инструментом Skill; отказ — пользователь вводит команду.
  assert.match(body, /инструментом Skill не вызывай/, 'Р-3: ядро');
  assert.ok(/^Навыки только по команде — файлом \(путь выше\), инструментом Skill не вызывай/m.test(body), 'Р-3: в задании исполнителю');
  // Р-6: фронт исключает и claimed, и ready-for-human.
  assert.match(body, /\*\*Фронт\*\*[^\n]*не `claimed` и не `ready-for-human`/, 'Р-6: фронт');
  // Р-7, Р-8, Р-5, М-7, Р-11 — строки задания.
  for (const s of ['новые тикеты, правку и удаление других тикетов', 'prototype — без шага сохранения в ветку', 'research — без веток и push',
    'git diff HEAD -- <файлы тикета>', 'не трёхточечный', 'швы tdd — из спека']) {
    assert.ok(body.includes(s), 'задание: ' + s);
  }
  // Р-4, Р-9 (без пользователя — без отправки до разбора), Р-1 (режим разрешений), лимиты, сжатие.
  const solo = auto.slice(auto.indexOf('## 1.'), auto.indexOf('## 2.'));
  const review = auto.slice(auto.indexOf('## 2.'));
  assert.ok(solo.length > 0 && review.length > 0, 'autonomous.md: разделы 1 (без пользователя) и 2 (разбор)');
  for (const s of ['«Auto (Рекомендую)»', '«Bypass permissions»', '«Остаюсь в Manual»', 'без `git push` и `--push`', 'mcp__ccd_session_mgmt__get_usage',
    '`not_applicable`', 'mcp__ccd_host__request_keep_awake', 'matt-skill.js', 'PhpStorm Always']) {
    assert.ok(solo.includes(s), 'autonomous.md §1: ' + s);
  }
  assert.ok(review.includes('`--push`') && review.includes('git show --stat'), 'autonomous.md §2: отправка после разбора');
  // 47.8ж: /kit:step-done сам добавляет --push при «Удалённом репозитории» — шаги разбора без него, отправка — когда разобраны все.
  assert.match(review, /^1\. [^\n]*шагом с буквой[^\n]*без `--push`/m, 'autonomous.md §2 п. 1: шаг исправления — без --push');
  assert.match(review, /^4\. [^\n]*разобраны все[^\n]*`--push`/m, 'autonomous.md §2 п. 4: отправка — когда разобраны все');
  assert.ok(solo.includes('до конца разбора'), 'autonomous.md §1: без отправки до конца разбора');
  // 47.8ж: фронт — как в tracker.md: блокеры resolved или wontfix, метки needs-* — не во фронте.
  assert.match(body, /\*\*Фронт\*\*[^\n]*все из `Blocked by` — `resolved` или `wontfix`[^\n]*не `needs-\*`/, '47.8ж: фронт в ядре');
  // Р-13: справка трекера — источник и лицензия, места kit, поля, ответ, вопрос и «готово».
  assert.match(tracker.split('\n').slice(0, 4).join('\n'), /mattpocock-skills 1\.3\.1[^\n]*MIT/, 'tracker.md: строка об источнике в начале');
  for (const s of ['map.md', '<тема>-build/issues/NN-<slug>.md', 'README.md', 'Type:', 'research', 'prototype', 'grilling', 'task',
    'Status: claimed', 'Status: ready-for-human', 'Status: resolved', '**Status:** ready-for-agent', 'Blocked by:', '## Answer', 'Decisions so far',
    '## Comments', '«Готово:»', '/setup-matt-pocock-skills']) {
    assert.ok(tracker.includes(s), 'tracker.md: ' + s);
  }
});

test('project-init: система Мэтта — вопрос, параметр, плагин на проект и выключение superpowers (п. 4.6а)', () => {
  const read = (...p) => fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', ...p), 'utf8');
  const init = read('SKILL.md');
  for (const s of ['«Вести проект по системе Мэтта Покока?»', '### 4.6а Система Мэтта', 'scripts/matt-skill.js" --status',
    'claude plugin install mattpocock-skills@claude-plugins-official --scope project',
    'claude plugin enable mattpocock-skills@claude-plugins-official --scope project',
    'claude plugin disable superpowers@claude-plugins-official --scope project',
    'claude plugin disable mattpocock-skills@claude-plugins-official --scope project',
    'claude plugin enable superpowers@claude-plugins-official --scope project', 'перезапустите сессию',
    // 47.8а: строка «Крупная задача» правил проекта — по ответу (шаблон и смена ответа в существующем файле).
    'вариант строки «Крупная задача» по `/kit:matt`', 'строку «Крупная задача» в `.claude/CLAUDE.md` — на вариант по ответу']) {
    assert.ok(init.includes(s), 'project-init: ' + s);
  }
  assert.match(read('templates', 'CLAUDE.md'), /^- Система Мэтта: \{\{да \| нет\}\}$/m);
});

test('project-init: исправления по глубокому исследованию — worktree, маркетплейс, ID шага не по тикету (47.8е)', () => {
  const init = skill('project-init').body;
  const s46a = init.slice(init.indexOf('### 4.6а Система Мэтта'), init.indexOf('### 4.7'));
  // Р-22: сессия в worktree — команды claude plugin не запускать; маркетплейс не найден — добавить и повторить.
  for (const s of ['.claude/worktrees/', 'claude plugin marketplace add anthropics/claude-plugins-official']) {
    assert.ok(s46a.includes(s), 'project-init п. 4.6а: ' + s);
  }
  // 47.8е, раунд 1: сессия в worktree — стоп уже в разведке, до записей и шага 4.8 на ветке worktree.
  const s1 = init.slice(init.indexOf('## 1. Разведка'), init.indexOf('## 2. Вопросы'));
  for (const s of ['.claude/worktrees/', 'этот запуск дальше не веди и шаг не закрывай']) assert.ok(s1.includes(s), 'project-init п. 1: ' + s);
  // Р-10: шаг не по тикету в этапе Мэтта — N.0а, N.0б: номера без буквы заняты тикетами.
  const s48 = init.slice(init.indexOf('### 4.8 Закрыть шаг'));
  assert.ok(s48.includes('`N.0а`'), 'project-init п. 4.8: N.0а');
});

test('README (47.8ж): раздел Мэтта — по коду: окружение режима без пользователя, бисекция в копии, сессия в worktree, lessons/*.html', () => {
  const readme = readmeNow();
  const matt = readme.slice(readme.indexOf('## Система Мэтта Покока'), readme.indexOf('## Параметры проекта'));
  // serverEnv: «дев» — дев, остальное (и пустое) — прод.
  assert.ok(!matt.includes('с окружением «прод» режим не включается'), 'README: окружение «прод» вместо «не дев»');
  assert.ok(matt.includes('окружение не «дев» (пустое — тоже прод)'), 'README: окружение как в коде');
  // guard-bash: перезапись с целью вне проекта проходит — совет README исполним.
  assert.ok(matt.includes('`git clone <проект> <временная папка>`, затем `git -C <копия> bisect …`'), 'README: бисекция в копии');
  // session-start: сессия в worktree приложения — просьба открыть основную папку.
  assert.ok(matt.includes('сессии, открытой в worktree'), 'README: сессия в worktree');
  // guard-matt: из lessons/ — только уроки HTML.
  for (const s of [readme, matt]) {
    assert.ok(s.includes('`lessons/*.html`') && !s.includes('`lessons/`'), 'README: lessons/*.html');
  }
});

test('снимок базы (4.2.0): /kit:db, снимок в step-done и sync, db-snapshot.php в библиотеке /kit:server', () => {
  const skill = (name) => fs.readFileSync(path.join(PLUGIN, 'skills', name, 'SKILL.md'), 'utf8');
  const { fm, body } = frontmatter(path.join(PLUGIN, 'skills', 'db', 'SKILL.md'));
  assert.equal(fm.name, 'db');
  assert.match(fm.description, /1С-Битрикс/);
  assert.match(fm.description, /\/kit:db/);
  for (const s of ['db-snapshot.js" --commit', '300000', 'только по SSH', 'kit-commit.js']) assert.ok(body.includes(s), 'db: ' + s);
  const done = fs.readFileSync(path.join(PLUGIN, 'skills', 'step-done', 'reference', 'db.md'), 'utf8');
  for (const s of ['db-snapshot.js"', 'Шаг менял базу', 'база: снимок включён', 'без `--commit`', '300000', 'NOTES']) assert.ok(done.includes(s), 'step-done/reference/db.md: ' + s);
  assert.ok(skill('step-done').includes('reference/<имя>.md'), 'ядро step-done: ссылка на справки из «Режим»');
  const sync = skill('sync');
  for (const s of ['db-snapshot.js" --commit', 'снимок базы - только по SSH', '.kit/db/']) assert.ok(sync.includes(s), 'sync: ' + s);
  assert.match(skill('server'), /`db-snapshot\.php` — .*только по SSH/);
});
