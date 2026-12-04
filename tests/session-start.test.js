'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeProject, writeFiles, runScript } = require('./helpers');
const { ALPHA_CLAUDE_MD, GAMMA_CLAUDE_MD, paramsMd, progressMd, journalFiles } = require('./fixtures');
const { kitInfo } = require('../plugins/kit/scripts/lib/project');
const { orchestratorRules, STAGE_CHAT_MARK } = require('../plugins/kit/scripts/session-start');

// Хук отдаёт JSON (с 3.1.0): stdout — контекст Claude, user — напоминание пользователю.
// env — переменные окружения хука (например CLAUDE_PROJECT_DIR).
const runEnv = (dir, env = {}) => {
  const r = runScript('session-start.js', {
    input: { hook_event_name: 'SessionStart', source: 'startup', cwd: dir },
    env,
  });
  if (!r.stdout) return { ...r, user: '' };
  const o = JSON.parse(r.stdout);
  assert.equal(o.hookSpecificOutput.hookEventName, 'SessionStart');
  return { ...r, stdout: o.hookSpecificOutput.additionalContext, user: o.systemMessage || '' };
};
const run = (dir) => runEnv(dir);
// Этап 56: в проекте со скиллами (.claude/skills/<имя>/SKILL.md) решения о коде в спеке и плане сверяются со скиллами.
const SKILLS_RULE = /^- Скиллы проекта \(\.claude\/skills\): .*«\(скилл: <имя>\)».*«\(скилл: нет\)»/m;
const SKILL_FILE = { '.claude/skills/bitrix-framework/SKILL.md': '---\nname: bitrix-framework\n---\n' };
const VERSION = require('../plugins/kit/.claude-plugin/plugin.json').version;

test('чужой проект — тишина', () => {
  const r = run(makeProject({ 'index.php': '<?php' }));
  assert.equal(r.code, 0);
  assert.equal(r.stdout, '');
});

test('alpha: «Сейчас», общие правила, Always и «код пишет Claude»', () => {
  const r = run(makeProject({ '.claude/CLAUDE.md': ALPHA_CLAUDE_MD, ...journalFiles() }));
  assert.equal(r.code, 0);
  assert.match(r.stdout, /## Сейчас \(из \.kit\/progress\.md\)/);
  assert.match(r.stdout, /1\.2 — инвентаризация на проде/);
  assert.match(r.stdout, /\/kit:step-done/);
  assert.match(r.stdout, /AskUserQuestion/);
  assert.match(r.stdout, /PhpStorm Always/);
  assert.match(r.stdout, /Код пишет Claude/);
  assert.doesNotMatch(r.stdout, /Код пишет пользователь/);
  assert.doesNotMatch(r.stdout, /нет раздела «Параметры для агентов»/);
  assert.doesNotMatch(r.stdout, /в старом формате/, 'журнал kit 3.0 — без правила о переезде');
});

test('superpowers по правилам kit: правило всегда, с путём к шаблону спеки; ветки и worktree — только при автозаливке', () => {
  const md = paramsMd({ 'Код пишет': 'Claude', 'Выкладка': 'PhpStorm Always' });
  const alpha = run(makeProject({ '.claude/CLAUDE.md': md, '.kit/progress.md': progressMd() })).stdout;
  assert.match(alpha, /- Superpowers по правилам kit: спеки и планы — в \.kit\/work\/ \(spec-<тема>\.md по шаблону .*\/skills\/project-init\/templates\/spec\.md, plan-<тема>\.md с разделом «Чек-лист» в начале: строка на задачу «- \[ \] N\.M — …», шаги внутри задач — без чекбоксов\), не в docs\/superpowers\//);
  assert.match(alpha, /коммит только через \/kit:step-done; задача плана = шаг kit N\.M/);
  const tpl = /по шаблону (\S+?), plan/.exec(alpha)[1];
  assert.ok(require('fs').existsSync(tpl), 'шаблон есть: ' + tpl);
  assert.match(alpha, /Superpowers при автозаливке: без отдельных веток и worktree/);
  const gamma = run(makeProject({ '.claude/CLAUDE.md': GAMMA_CLAUDE_MD, ...journalFiles() })).stdout;
  assert.doesNotMatch(gamma, /Superpowers при автозаливке/, 'выкладка вручную — без правила про ветки');
});

test('журнал по частям: строка о journal/ — только если папка есть', () => {
  const md = paramsMd({ 'Код пишет': 'Claude', 'Выкладка': 'вручную' });
  const split = run(makeProject({ '.claude/CLAUDE.md': md, '.kit/progress.md': progressMd(), '.kit/journal/decisions.md': '# решения\n' })).stdout;
  assert.ok(split.includes('- Журнал по частям: решения — .kit/journal/decisions.md, баги — .kit/journal/bugs.md, '
    + 'справочник и материалы заказчика — .kit/journal/reference.md, закрытые этапы — .kit/journal/stages/; ищи и там.'), split);
  const single = run(makeProject({ '.claude/CLAUDE.md': md, '.kit/progress.md': progressMd() })).stdout;
  assert.doesNotMatch(single, /Журнал по частям/);
});

test('git worktree в .claude/worktrees/ при PhpStorm Always — предупреждение про автозаливку', () => {
  const files = { '.claude/CLAUDE.md': ALPHA_CLAUDE_MD, ...journalFiles() };
  const main = makeProject();
  const wt = writeFiles(path.join(main, '.claude', 'worktrees', 'brave-turing-1a2b3c'), files);
  const r = run(wt);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /PhpStorm Always/);
  assert.match(r.stdout, /Сессия работает в git worktree — правки здесь не попадут на сервер автозаливкой основной папки/);
  assert.ok(r.stdout.indexOf('git worktree') > r.stdout.indexOf('Код пишет Claude'), 'предупреждение — после правила «Код пишет Claude»');
  const viaEnv = runScript('session-start.js', { input: {}, env: { CLAUDE_PROJECT_DIR: wt.replace(/\\/g, '/') } });
  assert.match(viaEnv.stdout, /git worktree/);
  assert.doesNotMatch(run(makeProject(files)).stdout, /git worktree/, 'основная папка — без предупреждения');
  const manual = writeFiles(path.join(main, '.claude', 'worktrees', 'manual'), { '.claude/CLAUDE.md': GAMMA_CLAUDE_MD });
  assert.doesNotMatch(run(manual).stdout, /git worktree/, 'выкладка вручную — без предупреждения');
});

test('старый формат — правило о переезде с признаками через «; »; правил автозаливки по старому значению нет (с 3.0.0)', () => {
  const md = paramsMd({ 'Окружение': 'дев+прод', 'Выкладка': 'вручную; дев — PhpStorm Always' });
  const out = run(makeProject({ '.claude/CLAUDE.md': md, '.kit/progress.md': progressMd() })).stdout;
  assert.ok(out.includes('- Журнал или параметры в старом формате (журнал одним файлом; Окружение: дев+прод; Выкладка: вручную; дев — PhpStorm Always) '
    + '— до работы предложи пользователю /kit:project-init: переезд на формат kit 4.0.\n'), out);
  assert.doesNotMatch(out, /Автозаливка на дев|любое сохранение в проекте сразу уходит/);
});

test('правила «Код пишет пользователь» нет ни при каком параметре (с 3.0.0)', () => {
  for (const who of ['пользователь', 'Claude', '—']) {
    const out = run(makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Код пишет': who }), ...journalFiles() })).stdout;
    assert.doesNotMatch(out, /Код пишет пользователь/, who);
  }
});

test('проверка результата на сервере — только при адресе сервера окружения, одним пакетным вызовом браузера (с 3.0.0)', () => {
  const out = (params) => run(makeProject({ '.claude/CLAUDE.md': paramsMd(params), ...journalFiles() })).stdout;
  const rule = /- Код пишет Claude: после записи проверить результат на сервере/;
  assert.doesNotMatch(out({ 'Код пишет': 'Claude', 'Прод': '—', 'Дев': '—' }), rule, 'без адреса — правила нет');
  const prod = out({ 'Прод': 'shop.example.com' });
  assert.match(prod, rule);
  assert.match(prod, /страницу проверяй одним пакетным вызовом \(browser_batch: открыть, снимок на десктопе, мобильная ширина, перезагрузка, снимок\), снимки — уменьшенные/);
  assert.doesNotMatch(out({ 'Окружение': 'дев', 'Прод': 'shop.example.com' }), rule, '«дев» — адрес берётся из «Дев»');
  assert.match(out({ 'Окружение': 'дев', 'Дев': 'dev.example.com' }), rule);
});

test('только журнал — подсказка про /kit:project-init', () => {
  const r = run(makeProject({ '.kit/progress.md': progressMd() }));
  assert.match(r.stdout, /## Сейчас/);
  assert.match(r.stdout, /нет раздела «Параметры для агентов» — предложи пользователю \/kit:project-init/);
});

test('только параметры, журнала нет', () => {
  const r = run(makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Режим': 'общий' }) }));
  assert.match(r.stdout, /Журнала \.kit\/progress\.md нет/);
  assert.match(r.stdout, /Правила процесса/);
  assert.doesNotMatch(r.stdout, /в старом формате/, 'журнала ещё нет — это не старый формат');
});

test('длинное «Сейчас» обрезается', () => {
  const r = run(makeProject({ '.kit/progress.md': progressMd('- **Этап:** ' + 'я'.repeat(10000)) }));
  assert.match(r.stdout, /обрезано — полностью в \.kit\/progress\.md/);
  assert.ok(r.stdout.length < 8000, 'длина ' + r.stdout.length);
});

test('CLAUDE_PROJECT_DIR важнее cwd; мусор на stdin не ломает хук', () => {
  const dir = makeProject({ '.kit/progress.md': progressMd() });
  const r = runScript('session-start.js', { input: 'не json', env: { CLAUDE_PROJECT_DIR: dir } });
  assert.equal(r.code, 0);
  assert.match(r.stdout, /## Сейчас/);
});

test('документы — правило про .kit без подсказки о переезде; журнал в docs/ или .claude/docs — правило старого формата (с 4.0.0)', () => {
  const md = paramsMd({ 'Режим': 'bitrix', 'Выкладка': 'вручную' });
  const fresh = run(makeProject({ '.claude/CLAUDE.md': md, ...journalFiles() }));
  assert.match(fresh.stdout, /## Сейчас \(из \.kit\/progress\.md\)/);
  assert.ok(fresh.stdout.includes('- Документы проекта — в .kit/: планы, спеки, чек-листы, материалы — в work/, готовое — в archive/, '
    + 'реестр — раздел «Документы» журнала; новый документ — строкой DOCS в /kit:step-done.\n'), fresh.stdout);
  assert.doesNotMatch(fresh.stdout, /Переезд в \.kit/);
  const old = run(makeProject({ '.claude/CLAUDE.md': md, ...journalFiles(undefined, 'docs') }));
  assert.match(old.stdout, /- Журнал или параметры в старом формате \(журнал не в \.kit\) — до работы предложи пользователю \/kit:project-init: переезд на формат kit 4\.0\./);
  assert.doesNotMatch(old.stdout, /Переезд в \.kit/);
  for (const params of [md, paramsMd({ 'Режим': 'bitrix', 'Выкладка': 'вручную', 'Журнал': '.claude/docs/progress.md' })]) {
    const kit3 = run(makeProject({ '.claude/CLAUDE.md': params, ...journalFiles(undefined, '.claude/docs') }));
    assert.match(kit3.stdout, /- Журнал или параметры в старом формате \(журнал не в \.kit\) — до работы предложи пользователю \/kit:project-init: переезд на формат kit 4\.0\./);
  }
  assert.equal(run(makeProject({ 'index.php': '' })).stdout, '', 'вне kit-проекта — тишина');
});

test('правило просмотра перед коммитом — всегда, в том числе при «Коммит: сразу» (с 3.0.0)', () => {
  const rule = /- Коммит — после просмотра: \/kit:step-done показывает незакоммиченные изменения/;
  const out = (params) => run(makeProject({ '.claude/CLAUDE.md': paramsMd(params), ...journalFiles() })).stdout;
  assert.match(out({ 'Режим': 'общий' }), rule);
  assert.match(out({ 'Коммит': 'после просмотра' }), rule);
  assert.match(out({ 'Коммит': 'сразу' }), rule);
});

const XML = '<?xml version="1.0" encoding="UTF-8"?>\n<project version="4">\n  <component name="PublishConfigData" autoUpload="Always" serverName="alpha">\n  </component>\n</project>\n';

test('«Claude по SSH»: правило заливки в /kit:step-done, «Код пишет Claude» — проверка после заливки; правил автозаливки нет (с 2.17.0)', () => {
  const md = paramsMd({ 'Выкладка': 'Claude по SSH', 'Окружение': 'прод', 'Прод': 'https://shop.example.com' });
  const out = run(makeProject({ '.claude/CLAUDE.md': md, ...journalFiles() })).stdout;
  assert.match(out, /- Выкладка: Claude по SSH — правки остаются локально, пока \/kit:step-done не зальёт их после просмотра/);
  assert.match(out, /Вне \/kit:step-done на сервер не заливай/);
  assert.match(out, /- Код пишет Claude: результат на сервере проверяй после заливки в \/kit:step-done .*browser_batch/);
  assert.doesNotMatch(out, /после записи проверить результат на сервере/);
  assert.doesNotMatch(out, /PhpStorm Always|Superpowers при автозаливке|уедут на сервер дважды/);
  assert.match(out, /после ответа «Коммитить» \(в режиме «Claude по SSH» — «Залить на сервер»\)/, 'К60: правило просмотра');
});

test('«Claude по SSH», а в deployment.xml автозаливка — предупреждение; без Always и при «PhpStorm Always» — нет', () => {
  const md = paramsMd({ 'Код пишет': 'Claude', 'Выкладка': 'Claude по SSH' });
  const base = { '.claude/CLAUDE.md': md, '.kit/progress.md': progressMd() };
  const on = run(makeProject({ ...base, '.idea/deployment.xml': XML })).stdout;
  assert.match(on, /в PhpStorm включена автозаливка .*уедут на сервер дважды/);
  assert.match(on, /Tools → Deployment → Automatic Upload/);
  const off = run(makeProject({ ...base, '.idea/deployment.xml': XML.replace(' autoUpload="Always"', '') })).stdout;
  assert.doesNotMatch(off, /уедут на сервер дважды/);
  const always = run(makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Выкладка': 'PhpStorm Always' }), '.kit/progress.md': progressMd(),
    '.idea/deployment.xml': XML })).stdout;
  assert.doesNotMatch(always, /уедут на сервер дважды/, 'при PhpStorm Always автозаливка — норма');
});

test('PhpStorm Always при «Окружение: дев» — сохранение уходит на дев-сервер; при «прод» — на сервер', () => {
  const dev = run(makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Выкладка': 'PhpStorm Always', 'Окружение': 'дев' }), '.kit/progress.md': progressMd() })).stdout;
  assert.match(dev, /- Выкладка: PhpStorm Always — любое сохранение в проекте сразу уходит на дев-сервер\./);
  const prod = run(makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Выкладка': 'PhpStorm Always', 'Окружение': 'прод' }), '.kit/progress.md': progressMd() })).stdout;
  assert.match(prod, /- Выкладка: PhpStorm Always — любое сохранение в проекте сразу уходит на сервер\./);
});

test('версия kit: совпала — тихо, иначе напоминание пользователю и строка в контекст', () => {
  const at = (v) => run(makeProject({ '.claude/CLAUDE.md': paramsMd(v === undefined ? {} : { 'Версия kit': v }), ...journalFiles() }));
  const same = at(VERSION);
  assert.equal(same.user, '');
  assert.doesNotMatch(same.stdout, /Версия kit в проекте|Проект настроен на kit/);
  const none = at();
  assert.match(none.user, /^\[kit\] Версия kit в проекте не отмечена \(установлен .+\) — запустите \/kit:project-init/);
  assert.match(none.stdout, /- Версия kit в проекте не отмечена .*решает он\./);
  assert.match(at('0.0.1').user, new RegExp('Проект настроен на kit 0\.0\.1, установлен ' + VERSION.replace(/\./g, '\.') + ' — запустите /kit:project-init'));
  assert.match(at('99.0.0').user, /Проект настроен на kit 99\.0\.0, а установлен более старый .+ — обновите плагин/);
  assert.match(at('3.x').user, /Проект настроен на kit 3\.x, установлен/, 'не разобрана — тоже расхождение');
  const noParams = run(makeProject({ '.kit/progress.md': progressMd() }));
  assert.equal(noParams.user, '', 'нет раздела параметров — своё правило, без напоминания');
});

// Правило оркестратора (51.8, Т-10): главный чат запускает чат этапа, чат этапа узнаёт себя по метке в задании.
// Путь к справке - к установленному плагину (как у шаблона спека), абсолютный, с «/».
const PLUGIN_HERE = path.join(__dirname, '..', 'plugins', 'kit').replace(/\\/g, '/');
const STAGE_CHAT = PLUGIN_HERE + '/skills/step-done/reference/stage-chat.md';

test('обычный проект (51.8): две строки оркестратора, путь к stage-chat.md установленного плагина', () => {
  assert.equal(STAGE_CHAT_MARK, 'Чат этапа kit:');
  assert.ok(fs.existsSync(STAGE_CHAT), 'справка есть: ' + STAGE_CHAT);
  for (const deploy of ['вручную', 'PhpStorm Always', 'Claude по SSH']) {
    const dir = makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Выкладка': deploy, 'Версия kit': VERSION }), ...journalFiles() });
    const ctx = run(dir).stdout;
    const lines = orchestratorRules(kitInfo(dir));
    assert.equal(lines.length, 2, deploy + '\n' + lines.join('\n'));
    for (const l of lines) assert.ok(ctx.includes(l + '\n'), deploy + ': строки нет в выводе\n' + l);
    const [main, stage] = lines;
    assert.match(main, /^- Главный чат - оркестратор \(правило kit, глобальные правила его не отменяют\): /);
    assert.ok(main.includes(' ' + STAGE_CHAT + ';'), deploy + ': путь к справке\n' + main);
    for (const s of ['спеку и план этапа', 'шаг N.1', 'запусти чат этапа', 'шаги этапа сам не делай', 'ничего не пиши']) {
      assert.ok(main.includes(s), deploy + ': «' + s + '»');
    }
    assert.ok(stage.startsWith('- Задание начинается с «' + STAGE_CHAT_MARK + '» - ты чат этапа: '), stage);
    for (const s of ['/kit:step-done', 'других чатов не запускай', 'этап закрой и отчитайся', 'Нет инструмента запуска чатов', 'этапы идут в этом чате']) {
      assert.ok(stage.includes(s), deploy + ': «' + s + '»');
    }
    // Место - сразу после правила о документах.
    const docs = ctx.indexOf('- Документы проекта');
    assert.ok(docs >= 0 && ctx.indexOf(main) > docs && ctx.indexOf(stage) > ctx.indexOf(main), deploy);
    assert.equal(ctx.slice(docs).split('\n').slice(1, 3).join('\n'), main + '\n' + stage, deploy + ': строки идут сразу за правилом о документах');
    assert.ok(!/—/.test(main + stage), 'без длинного тире');
  }
});

// Худший случай (51.8; с 56.2 - единственный, вместо проекта Мэтта): всё, что удлиняет вывод, - сразу. Предел платформы -
// 10 000 символов на хук (больше - вывод уходит в файл, в контексте - превью 2 000 символов без правил); держим не больше 9 000.
test('худший случай (56.2): длинное «Сейчас», старый формат, версия не отмечена, bitrix со скиллами, Always и «Claude по SSH» из worktree - additionalContext не больше 9 000 символов', () => {
  const cache = 'C:/Users/' + 'u'.repeat(20) + '/.claude/plugins/cache/claude-kit/kit/' + VERSION;
  // Журнал в .claude/docs (старый формат: путь документов длиннее, чем .kit) по частям со старыми таблицами,
  // «Сейчас» длиннее предела, «Окружение: дев+прод», адрес прода, версия kit не отмечена.
  const now = '- **Этап:** ' + 'вопрос к заказчику о выгрузке остатков; '.repeat(150);
  const journal = {
    '.claude/docs/progress.md': ['# Журнал работ — тест', '', '## Сейчас', '', now, '', '## Этап 1 — изучение', '',
      '| Шаг | Статус | Что сделано |', '|---|---|---|', '| 1.1 | ✅ | тест |', ''].join('\n'),
    '.claude/docs/journal/decisions.md': '# Решения\n\n| Дата | Решение |\n|---|---|\n| 2026-10-01 | тест |\n',
    // 56.2: скиллы в проекте и режим bitrix - строка о сверке со скиллами в самом длинном виде.
    ...SKILL_FILE,
  };
  const params = { 'Журнал': '.claude/docs/progress.md', 'Режим': 'bitrix', 'Окружение': 'дев+прод', 'Прод': 'https://shop.example.com' };
  const main = makeProject();
  const wt = writeFiles(path.join(main, '.claude', 'worktrees', 'brave-turing-1a2b3c'),
    { '.claude/CLAUDE.md': paramsMd({ ...params, 'Выкладка': 'PhpStorm Always' }), ...journal });
  // «Claude по SSH» из worktree: автозаливку PhpStorm хук ищет в основной папке.
  const ssh = makeProject({ '.idea/deployment.xml': XML });
  const sshWt = writeFiles(path.join(ssh, '.claude', 'worktrees', 'brave-turing-1a2b3c'),
    { '.claude/CLAUDE.md': paramsMd({ ...params, 'Выкладка': 'Claude по SSH' }), ...journal });
  const cases = [
    ['Always на прод из worktree', run(wt).stdout, /Сессия работает в git worktree[\s\S]*Superpowers при автозаливке/],
    ['Claude по SSH с автозаливкой из worktree', run(sshWt).stdout, /уедут на сервер дважды[\s\S]*результат на сервере проверяй после заливки/],
  ];
  for (const [name, ctx, own] of cases) {
    for (const re of [own, /обрезано — полностью в/, /Версия kit в проекте не отмечена/, /Журнал по частям/,
      /в старом формате \(журнал не в \.kit; нет столбца «Как проверено»; старая таблица решений; Окружение: дев\+прод\)/,
      /Superpowers по правилам kit/, /- Главный чат - оркестратор/, /- Задание начинается с «Чат этапа kit:»/,
      /сверь со скиллами: bitrix-framework и профильный/]) {
      assert.match(ctx, re, name);
    }
    assert.ok(ctx.includes(STAGE_CHAT), name + ': путь к плагину в выводе');
    const len = ctx.split(PLUGIN_HERE).join(cache).length;
    assert.ok(len <= 9000, name + ': ' + len + ' символов');
  }
});


test('скиллы проекта (56.2): строка о сверке есть при .claude/skills/x/SKILL.md, общий режим - без bitrix-framework', () => {
  const ctx = run(makeProject({ '.claude/CLAUDE.md': paramsMd({}), '.kit/progress.md': progressMd(),
    '.claude/skills/x/SKILL.md': '---\nname: x\n---\n' })).stdout;
  assert.match(ctx, SKILLS_RULE);
  const line = SKILLS_RULE.exec(ctx)[0];
  assert.match(line, /решения о коде в спеке и плане - /);
  assert.doesNotMatch(line, /тикет/, 'без тикетов');
  assert.doesNotMatch(line, /bitrix-framework/);
  assert.ok(!/[—–]/.test(line), 'без длинного и короткого тире');
});

test('скиллы проекта (56.2): строки нет без .claude/skills, при пустой папке, при папке без SKILL.md, при файлах в .claude/skills и при .claude/skills - файле', () => {
  const base = { '.claude/CLAUDE.md': paramsMd({ 'Режим': 'bitrix' }), '.kit/progress.md': progressMd() };
  const empty = makeProject(base);
  fs.mkdirSync(path.join(empty, '.claude', 'skills'));
  for (const [name, dir] of [
    ['без .claude/skills', makeProject(base)],
    ['пустая .claude/skills', empty],
    ['папка без SKILL.md', makeProject({ ...base, '.claude/skills/x/README.md': 'x' })],
    ['только файлы', makeProject({ ...base, '.claude/skills/SKILL.md': 'x' })],
    ['.claude/skills - файл', makeProject({ ...base, '.claude/skills': 'x' })],
  ]) {
    const r = run(dir);
    assert.equal(r.code, 0, name);
    assert.match(r.stdout, /## Правила процесса/, name);
    assert.doesNotMatch(r.stdout, /Скиллы проекта/, name);
  }
});

test('скиллы проекта (56.2): режим bitrix - bitrix-framework и профильный', () => {
  const ctx = run(makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Режим': 'bitrix' }), '.kit/progress.md': progressMd(), ...SKILL_FILE })).stdout;
  assert.match(SKILLS_RULE.exec(ctx)[0], /сверь со скиллами: bitrix-framework и профильный/);
});

test('скиллы проекта (56.2): не kit-проект со .claude/skills - вывода нет', () => {
  const r = run(makeProject({ 'index.php': '<?php', ...SKILL_FILE }));
  assert.equal(r.code, 0);
  assert.equal(r.stdout, '');
});

// С 5.0.0 (этап 56) kit систему Мэтта не ведёт: строка «Система Мэтта: да» в старом проекте ничего не включает.
test('строка «Система Мэтта: да» (56.2): правила superpowers и оркестратора на месте, о Мэтте ни слова, пользователю - только о версии', () => {
  const dir = makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Выкладка': 'PhpStorm Always', 'Система Мэтта': 'да', 'Версия kit': VERSION }),
    '.kit/progress.md': progressMd() });
  const r = run(dir);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /Superpowers по правилам kit/);
  assert.match(r.stdout, /Superpowers при автозаливке/);
  assert.match(r.stdout, /- Главный чат - оркестратор/);
  assert.doesNotMatch(r.stdout, /Мэтт|mattpocock|\/kit:matt/i);
  assert.equal(r.user, '');
});
