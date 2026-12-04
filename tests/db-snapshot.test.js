'use strict';
// db-snapshot.js (этап 54): снимок структуры и настроек базы Битрикса в .kit/db/ - раскладка, повтор, удаление, маскировка,
// коды, --out, --commit. Сервер - заглушка fake-ssh.js (FAKE_SSH_OUT - готовый вывод PHP с метками).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { runScript, makeProject, gitRepo, git, tmpDir } = require('./helpers');
const { extractJson, layout, diffFiles, MARK_BEGIN, MARK_END } = require('../plugins/kit/scripts/db-snapshot');

const FAKE = path.join(__dirname, 'fake-ssh.js');
const params = (lines) => '# Проект\n\n## Параметры для агентов\n\n' + lines.join('\n') + '\n';
const BITRIX = ['- Режим: bitrix', '- SSH прод: host:/var/www/site'];
const claudeMd = (lines = BITRIX) => ({ '.claude/CLAUDE.md': params(lines) });

function snap(over = {}) {
  return {
    version: 1,
    charset: 'UTF-8',
    sites: [{ LID: 's1', NAME: 'Сайт', DIR: '/', DEF: 'Y', ACTIVE: 'Y', DOMAINS: ['site.example.com'], TEMPLATES: [] }],
    iblockTypes: [{ ID: 'catalog', SECTIONS: 'Y', LANG: { ru: { NAME: 'Каталог' } } }],
    iblocks: [{
      ID: '5', CODE: 'clothes', IBLOCK_TYPE_ID: 'catalog', NAME: 'Одежда', TIMESTAMP_X: '2026-12-04 10:00:00',
      FIELDS: { CODE: { IS_REQUIRED: 'N' } }, RIGHTS: { 2: 'R' },
      PROPERTIES: [
        { ID: '11', CODE: 'WARRANTY', PROPERTY_TYPE: 'S', NAME: 'Гарантия' },
        { ID: '12', CODE: 'COLOR', PROPERTY_TYPE: 'L', NAME: 'Цвет', ENUMS: [
          { ID: '2', XML_ID: 'red', VALUE: 'Красный', SORT: '200', DEF: 'N' },
          { ID: '1', XML_ID: 'blue', VALUE: 'Синий', SORT: '100', DEF: 'Y' },
        ] },
      ],
    }],
    hlblocks: [{ ID: '1', NAME: 'Brands', TABLE_NAME: 'b_hl_brands', LANG: { ru: 'Бренды' } }],
    userFields: [{ ID: '30', ENTITY_ID: 'HLBLOCK_1', FIELD_NAME: 'UF_ICON', USER_TYPE_ID: 'file', ENUMS: [] }],
    options: [
      { MODULE_ID: 'main', SITE_ID: '', NAME: 'site_name', VALUE: 'Магазин' },
      { MODULE_ID: 'main', SITE_ID: '', NAME: '~update_check', VALUE: '2026-12-04' },
      { MODULE_ID: 'main', SITE_ID: '', NAME: 'smtp_password', VALUE: 'Qw3rty-123' },
      { MODULE_ID: 'sale', SITE_ID: 's1', NAME: 'api_key', VALUE: 'abc123def456' },
    ],
    mail: {
      types: [{ ID: '1', LID: 'ru', EVENT_NAME: 'NEW_ORDER', NAME: 'Новый заказ' }],
      messages: [{ ID: '7', EVENT_NAME: 'NEW_ORDER', SUBJECT: 'Заказ #ORDER_ID#', SITES: ['s1'] }],
    },
    agents: [{ MODULE_ID: 'main', NAME: 'CEvent::CleanUpAgent();', AGENT_INTERVAL: '86400', IS_PERIOD: 'N', ACTIVE: 'Y', LAST_EXEC: 'x', NEXT_EXEC: 'y' }],
    groups: [{ ID: '1', NAME: 'Администраторы', ACTIVE: 'Y' }],
    sale: { priceTypes: [{ ID: '1', NAME: 'BASE', BASE: 'Y' }], statuses: [{ ID: 'N', SORT: '100' }] },
    errors: {},
    ...over,
  };
}

const out = (s) => 'Notice: x\n' + MARK_BEGIN + '\n' + JSON.stringify(s) + '\n' + MARK_END + '\n';

function run(project, s, { args = [], env = {}, raw } = {}) {
  return runScript('db-snapshot.js', {
    args, cwd: project,
    env: { KIT_SSH: FAKE, FAKE_SSH_OUT: raw !== undefined ? raw : out(s), ...env },
  });
}

const db = (project, rel = '') => path.join(project, '.kit', 'db', rel);
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

test('db-snapshot: раскладка - файлы по разделам, отсев шума и маскировка настроек', () => {
  const p = makeProject(claudeMd());
  const r = run(p, snap());
  assert.equal(r.code, 0, r.stdout + r.stderr);
  for (const rel of ['sites.json', 'iblock/types.json', 'iblock/catalog/clothes.json', 'hlblock/Brands.json',
    'userfields/HLBLOCK_1.json', 'options/main.json', 'options/sale.json', 'mail/NEW_ORDER.json', 'agents.json',
    'groups.json', 'sale/priceTypes.json', 'sale/statuses.json']) {
    assert.ok(fs.existsSync(db(p, rel)), rel);
  }
  const main = readJson(db(p, 'options/main.json'));
  assert.deepEqual(main, { '': { site_name: 'Магазин', smtp_password: '***' } });
  assert.deepEqual(readJson(db(p, 'options/sale.json')), { s1: { api_key: '***' } });
  const ib = fs.readFileSync(db(p, 'iblock/catalog/clothes.json'), 'utf8');
  assert.doesNotMatch(ib, /TIMESTAMP_X/);
  assert.ok(ib.endsWith('}\n') && !ib.includes('\r'), 'LF и перевод строки в конце');
  const props = JSON.parse(ib).PROPERTIES;
  assert.deepEqual(props.map((x) => x.CODE), ['COLOR', 'WARRANTY'], 'свойства по коду');
  assert.deepEqual(props[0].ENUMS.map((x) => x.XML_ID), ['blue', 'red'], 'значения по XML_ID');
  assert.deepEqual(Object.keys(JSON.parse(ib)), Object.keys(JSON.parse(ib)).slice().sort(), 'ключи по алфавиту');
  assert.doesNotMatch(fs.readFileSync(db(p, 'agents.json'), 'utf8'), /LAST_EXEC|NEXT_EXEC/);
  assert.match(r.stdout, /Изменены файлы:\n(?:".kit\/db\/[^"]+"\n)+/);
  assert.match(r.stdout, /".kit\/db\/iblock\/catalog\/clothes.json"/);
});

test('db-snapshot: повтор без изменений - «нет», файлы те же', () => {
  const p = makeProject(claudeMd());
  assert.equal(run(p, snap()).code, 0);
  const before = fs.readFileSync(db(p, 'iblock/catalog/clothes.json'));
  const s = snap();
  s.iblocks[0].TIMESTAMP_X = '2026-12-05 11:00:00';
  s.options.push({ MODULE_ID: 'main', SITE_ID: '', NAME: '~update_check', VALUE: 'другое' });
  const r = run(p, s);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stdout, /Снимок базы: без изменений/);
  assert.match(r.stdout, /Изменены файлы:\nнет/);
  assert.deepEqual(fs.readFileSync(db(p, 'iblock/catalog/clothes.json')), before);
});

test('db-snapshot: исчезнувшая сущность удаляется, изменение названо в сводке', () => {
  const p = makeProject(claudeMd());
  assert.equal(run(p, snap()).code, 0);
  const s = snap({ iblocks: [] });
  s.userFields.push({ ID: '31', ENTITY_ID: 'HLBLOCK_1', FIELD_NAME: 'UF_NAME', USER_TYPE_ID: 'string' });
  const r = run(p, s);
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!fs.existsSync(db(p, 'iblock/catalog/clothes.json')));
  assert.ok(!fs.existsSync(db(p, 'iblock/catalog')), 'пустая папка убрана');
  assert.match(r.stdout, /".kit\/db\/iblock\/catalog\/clothes.json"/);
  assert.match(r.stdout, /удалено: инфоблок catalog\/clothes/);
  assert.match(r.stdout, /поля HLBLOCK_1: \+UF_NAME/);
});

test('db-snapshot: упавший раздел не удаляет свои файлы, сводка его называет', () => {
  const p = makeProject(claudeMd());
  assert.equal(run(p, snap()).code, 0);
  const s = snap({ errors: { sale: 'модуль не установлен' } });
  delete s.sale;
  const r = run(p, s);
  assert.equal(r.code, 0, r.stderr);
  assert.ok(fs.existsSync(db(p, 'sale/priceTypes.json')));
  assert.match(r.stdout, /sale/);
  assert.match(r.stdout, /модуль не установлен/);
});

test('db-snapshot: посторонний вывод вокруг меток - код 0; без меток или битый JSON - код 4, .kit/db не создана', () => {
  const p = makeProject(claudeMd());
  assert.equal(run(p, snap(), { raw: 'Warning: y\n' + out(snap()) + 'хвост\n' }).code, 0);
  for (const raw of ['просто текст\n', MARK_BEGIN + '\n{битый\n' + MARK_END + '\n']) {
    const q = makeProject(claudeMd());
    const r = run(q, null, { raw });
    assert.equal(r.code, 4, raw + r.stderr);
    assert.ok(!fs.existsSync(db(q)), raw);
  }
  assert.deepEqual(extractJson('x\n' + MARK_BEGIN + '\n{"a":1}\n' + MARK_END), { a: 1 });
  assert.deepEqual(extractJson('x\r\n' + MARK_BEGIN + '\r\n{"a":1}\r\n' + MARK_END + '\r\n'), { a: 1 });
  assert.equal(extractJson('{"a":1}'), null);
});

test('db-snapshot: имена файлов - недопустимые символы, пустой код, совпадение без учёта регистра', () => {
  const ib = (ID, CODE) => ({ ID, CODE, IBLOCK_TYPE_ID: 'news', PROPERTIES: [] });
  const { files } = layout(snap({ iblocks: [ib('1', 'a:b'), ib('7', ''), ib('3', 'Catalog'), ib('4', 'catalog'), ib('8', 'con')] }));
  const names = [...files.keys()].filter((f) => f.startsWith('iblock/news/')).sort();
  assert.deepEqual(names, ['iblock/news/Catalog-id-3.json', 'iblock/news/a_b.json', 'iblock/news/catalog-id-4.json',
    'iblock/news/con-id-8.json', 'iblock/news/id-7.json']);
  const again = layout(snap({ iblocks: [ib('4', 'catalog'), ib('3', 'Catalog'), ib('7', ''), ib('1', 'a:b'), ib('8', 'con')] }));
  assert.deepEqual([...again.files.keys()].filter((f) => f.startsWith('iblock/news/')).sort(), names, 'повтор - те же имена');
});

test('db-snapshot: русские названия из \\u - нормальный UTF-8 в файле', () => {
  const p = makeProject(claudeMd());
  const raw = MARK_BEGIN + '\n' + JSON.stringify(snap()).replace(/[\u0080-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) + '\n' + MARK_END + '\n';
  assert.ok(/^[\x00-\x7f]*$/.test(raw), 'вывод - только ASCII');
  assert.equal(run(p, null, { raw }).code, 0);
  assert.match(fs.readFileSync(db(p, 'iblock/catalog/clothes.json'), 'utf8'), /"NAME": "Одежда"/);
});

test('db-snapshot: коды - не bitrix и нет SSH - 2, нет подключения - 3, --out с --commit и лишнее - 4', () => {
  const r1 = run(makeProject(claudeMd(['- Режим: общий', '- SSH прод: host:/var/www/site'])), snap());
  assert.equal(r1.code, 2, r1.stderr);
  assert.match(r1.stderr, /bitrix/);
  const r2 = run(makeProject(claudeMd(['- Режим: bitrix', '- SSH прод: —'])), snap());
  assert.equal(r2.code, 2, r2.stderr);
  assert.match(r2.stderr, /только по SSH/);
  const p3 = makeProject(claudeMd(['- Режим: bitrix', '- SSH прод: down:/var/www/site']));
  const r3 = run(p3, snap());
  assert.equal(r3.code, 3, r3.stderr);
  assert.ok(!fs.existsSync(db(p3)));
  const p4 = makeProject(claudeMd());
  for (const args of [['--out', tmpDir(), '--commit'], ['--nope'], ['--timeout', '0'], ['лишний']]) {
    assert.equal(run(p4, snap(), { args }).code, 4, JSON.stringify(args));
  }
  const r5 = run(makeProject(claudeMd()), snap(), { env: { FAKE_SSH_EXIT: '255' } });
  assert.equal(r5.code, 1, r5.stderr);
  assert.equal(run(makeProject(claudeMd()), snap({ version: 2 })).code, 4);
});

test('db-snapshot: --out пишет в заданную папку, проект не трогает', () => {
  const p = makeProject(claudeMd());
  const dir = path.join(tmpDir(), 'db1');
  const r = run(p, snap(), { args: ['--out', dir] });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(fs.existsSync(path.join(dir, 'iblock', 'catalog', 'clothes.json')));
  assert.ok(!fs.existsSync(db(p)));
});

test('db-snapshot: окружение дев - SSH дев', () => {
  const p = makeProject(claudeMd(['- Режим: bitrix', '- Окружение: дев', '- SSH прод: down:/var/www/a', '- SSH дев: host:/var/www/b']));
  assert.equal(run(p, snap()).code, 0);
});

test('db-snapshot: --commit - один коммит только с .kit/db, заголовок не синхронизации; без изменений - коммита нет', () => {
  const p = gitRepo({ ...claudeMd(), 'other.txt': 'x\n' });
  fs.writeFileSync(path.join(p, 'other.txt'), 'изменён\n');
  const head0 = git(p, 'rev-parse', 'HEAD').trim();
  const r = run(p, snap(), { args: ['--commit'] });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(git(p, 'rev-list', '--count', head0 + '..HEAD').trim(), '1');
  const files = git(p, 'show', '--name-only', '--format=', 'HEAD').trim().split('\n');
  assert.ok(files.length > 5 && files.every((f) => f.startsWith('.kit/db/')), files.join(', '));
  const title = git(p, 'log', '-1', '--format=%s').trim();
  assert.match(title, /^БД прода: снимок - /);
  assert.doesNotMatch(title, /^(Прод|Дев): изменения без kit /);
  assert.match(git(p, 'status', '--porcelain'), /other\.txt/, 'чужое изменение не закоммичено');
  const s = snap({ iblocks: [] });
  const r2 = run(p, s, { args: ['--commit'] });
  assert.equal(r2.code, 0, r2.stdout + r2.stderr);
  assert.match(git(p, 'show', '--name-status', '--format=', 'HEAD'), /^D\t\.kit\/db\/iblock\/catalog\/clothes\.json/m, 'удаление закоммичено');
  const head2 = git(p, 'rev-parse', 'HEAD').trim();
  const r3 = run(p, s, { args: ['--commit'] });
  assert.equal(r3.code, 0, r3.stderr);
  assert.match(r3.stdout, /Снимок базы: без изменений/);
  assert.equal(git(p, 'rev-parse', 'HEAD').trim(), head2);
});

test('db-snapshot: diffFiles - пути под keep не удаляются', () => {
  const old = new Map([['a.json', '1'], ['sale/x.json', '2'], ['b.json', '3']]);
  const neu = new Map([['a.json', '1'], ['b.json', '4'], ['c.json', '5']]);
  assert.deepEqual(diffFiles(old, neu, ['sale/']), { added: ['c.json'], changed: ['b.json'], removed: [] });
  assert.deepEqual(diffFiles(old, neu, []).removed, ['sale/x.json']);
});

test('db-snapshot: маскировка по живому прогону - redirect_sid модуля security', () => {
  const { files } = layout(snap({ options: [{ MODULE_ID: 'security', SITE_ID: '', NAME: 'redirect_sid', VALUE: 'ot3mzgabcdef0123' }] }));
  assert.deepEqual(JSON.parse(files.get('options/security.json')), { '': { redirect_sid: '***' } });
});

test('db-snapshot: шумные настройки по живому прогону - без учёта регистра и в любом модуле', () => {
  const { files } = layout(snap({ options: [
    { MODULE_ID: 'main_sec', SITE_ID: '', NAME: 'WWALL_ACTUALIZE_RULES', VALUE: '1796373310' },
    { MODULE_ID: 'aspro.max', SITE_ID: 's1', NAME: 'GS_LAST_PACKET', VALUE: '{"time":1790064762}' },
    { MODULE_ID: 'main', SITE_ID: '', NAME: 'site_name', VALUE: 'Магазин' },
  ] }));
  assert.ok(!files.has('options/main_sec.json') && !files.has('options/aspro.max.json'));
  assert.ok(files.has('options/main.json'));
});
