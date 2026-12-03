'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { gitRepo, git, writeFiles, makeProject } = require('./helpers');
const { paramsMd, WORK_GITIGNORE } = require('./fixtures');
const { kitInfo } = require('../plugins/kit/scripts/lib/project');
const prod = require('../plugins/kit/scripts/lib/prod');

const { ENTRY_RE, entrySubject, md5NoCr, classify, entryBase, baseTree, FILE_LIMIT, ENTRY_LIMIT, skipTake, oursPaths, pendingDelete, inPending,
  summaryLine, MARK_FILE, readMark, writeMark, watcherExts, mergeVersions, bigOf, stopLines, md5Eol } = prod;

const PARAMS = { 'Режим': 'общий', 'Прод': 'https://alpha.example.com', 'Выкладка': 'вручную', 'План выкладки': 'plan.md' };
const ENTRY = 'Прод: изменения без kit на 2026-10-29 (1 файл)';
const plan = (rows, { del = '', delHead = '| Путь | Почему | Удалён |\n|---|---|---|' } = {}) => ['# Выкладка', '', '## Залито на прод', '',
  '| Шаг | Дата | Файлы | Коммит | Проверка |', '|---|---|---|---|---|',
  ...rows.map((c) => '| 1.1 | 2026-10-15 | a.php | `' + c + '` | ок |'), '', '## Удалить с сервера', '', delHead, del, ''].join('\n');
const commit = (dir, msg) => {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '--allow-empty', '-m', msg);
  return git(dir, 'rev-parse', 'HEAD').trim();
};
const kitRepo = (files = {}) => gitRepo({ '.claude/CLAUDE.md': paramsMd(PARAMS), 'a.php': '1', ...files });
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');

test('ENTRY_RE и предельные числа', () => {
  assert.ok(ENTRY_RE.test(ENTRY));
  assert.ok(ENTRY_RE.test('Дев: изменения без kit на 2026-10-29 (12 файлов)'));
  assert.ok(!ENTRY_RE.test('3.1: изменения без kit'));
  assert.ok(!ENTRY_RE.test('Прод: изменения с kit'));
  assert.equal(FILE_LIMIT, 10 * 1024 * 1024);
  assert.equal(ENTRY_LIMIT, 50 * 1024 * 1024);
  assert.equal(MARK_FILE, '.kit/prod.json');
});

test('classify: таблица Т-5 и отсутствие файла', () => {
  assert.equal(classify({ base: 'a', head: 'b', server: 'a' }), 'same');
  assert.equal(classify({ base: 'a', head: 'a', server: 'c' }), 'take');
  assert.equal(classify({ base: 'a', head: 'b', server: 'b' }), 'ours');
  assert.equal(classify({ base: 'a', head: 'b', server: 'c' }), 'merge');
  assert.equal(classify({ base: null, head: null, server: 'c' }), 'take');
  assert.equal(classify({ base: 'a', head: 'a', server: null }), 'take');
  assert.equal(classify({ base: 'a', head: null, server: 'a' }), 'same');
  assert.equal(classify({ base: null, head: 'b', server: null }), 'same');
  assert.equal(classify({ base: 'a', head: 'a', server: 'a' }), 'same', 'всё равно — ничего');
  assert.equal(classify({ base: null, head: 'b', server: 'c' }), 'merge', 'добавлен и у нас, и без нас, по-разному');
  assert.equal(classify({ base: null, head: 'b', server: 'b' }), 'ours', 'добавлен у нас и уже на сервере');
});

test('md5NoCr: CRLF и LF — один хеш, каждый \\r убирается, двоичные файлы', () => {
  assert.equal(md5NoCr(Buffer.from('a\r\nb\r\n')), md5NoCr(Buffer.from('a\nb\n')));
  assert.equal(md5NoCr(Buffer.from('a\nb\n')), md5('a\nb\n'));
  assert.equal(md5NoCr(Buffer.from('a\rb\r\r\n')), md5('ab\n'), 'одиночный \\r тоже');
  const bin = Buffer.from([0, 255, 13, 128, 13, 10, 7]);
  assert.equal(md5NoCr(bin), crypto.createHash('md5').update(Buffer.from([0, 255, 128, 10, 7])).digest('hex'));
  assert.match(md5NoCr(Buffer.alloc(0)), /^[0-9a-f]{32}$/);
  assert.equal(md5NoCr(Buffer.alloc(0)), 'd41d8cd98f00b204e9800998ecf8427e');
});

const overlayOf = (r) => [...r.overlay].sort((a, b) => (a[0] < b[0] ? -1 : 1));

test('entryBase: база — заливка (нет — первый коммит), поверх — пути своих коммитов синхронизации после неё; заливка после синхронизации — наложения нет (Р-24)', () => {
  const dir = kitRepo();
  const info = kitInfo(dir);
  const first = git(dir, 'rev-parse', 'HEAD').trim();
  const r0 = entryBase(dir, info, 'прод');
  assert.equal(r0.base, first);
  assert.equal(r0.source, 'первый коммит репозитория');
  assert.deepEqual(overlayOf(r0), []);
  assert.equal(r0.entries, 0);

  writeFiles(dir, { 'a.php': '2' });
  const step = commit(dir, '1.1: правка');
  fs.writeFileSync(path.join(dir, 'plan.md'), plan([step.slice(0, 9)]));
  commit(dir, '1.1а: план');
  const r1 = entryBase(dir, info, 'прод');
  assert.equal(r1.base, step);
  assert.equal(r1.base.length, 40);
  assert.equal(r1.source, '«Залито на прод» в plan.md');

  assert.deepEqual(overlayOf(r1), []);

  writeFiles(dir, { 'a.php': '3' });
  const entry = commit(dir, ENTRY);
  const r2 = entryBase(dir, info, 'прод');
  assert.equal(r2.base, step, 'коммит синхронизации позже заливки — не база, а наложение');
  assert.deepEqual(overlayOf(r2), [['a.php', entry]]);
  assert.equal(r2.entries, 1);
  assert.equal(r2.source, '«Залито на прод» в plan.md; поверх — 1 коммит синхронизации');

  writeFiles(dir, { 'a.php': '4' });
  const step2 = commit(dir, '1.2: правка');
  fs.writeFileSync(path.join(dir, 'plan.md'), plan([step.slice(0, 9), step2.slice(0, 9)]));
  commit(dir, '1.2а: план');
  const r3 = entryBase(dir, info, 'прод');
  assert.equal(r3.base, step2, 'заливка позже синхронизации — база для всех путей');
  assert.deepEqual(overlayOf(r3), []);
  assert.equal(r3.source, '«Залито на прод» в plan.md');
});

test('entryBase и baseTree: несколько коммитов синхронизации подряд — у пути версия из самого нового, что его менял; удалённого синхронизацией нет; незалитый шаг — не база', () => {
  const dir = kitRepo({ 'b.php': 'b', 'c.php': 'c' });
  const info = kitInfo(dir);
  const first = git(dir, 'rev-parse', 'HEAD').trim();
  writeFiles(dir, { 'a.php': 'наш шаг' });
  commit(dir, '1.1: правка, не залита');
  writeFiles(dir, { 'b.php': 'b1' });
  const e1 = commit(dir, ENTRY);
  writeFiles(dir, { 'b.php': 'b2' });
  fs.rmSync(path.join(dir, 'c.php'));
  const e2 = commit(dir, 'Прод: изменения без kit на 2026-10-30 (2 файла)');
  writeFiles(dir, { 'd.php': 'd' });
  const e3 = commit(dir, 'Прод: изменения без kit на 2026-10-30 (1 файл)'); // вторая часть той же синхронизации (Р-16)
  const r = entryBase(dir, info, 'прод');
  assert.equal(r.base, first);
  assert.equal(r.entries, 3);
  assert.deepEqual(overlayOf(r), [['b.php', e2], ['c.php', e2], ['d.php', e3]]);
  assert.equal(r.source, 'первый коммит репозитория; поверх — 3 коммита синхронизации');
  assert.notEqual(e1, e2);
  const t = baseTree(dir, r);
  const blob = (rev, p) => git(dir, 'rev-parse', rev + ':' + p).trim();
  assert.equal(t.get('a.php').oid, blob(first, 'a.php'), 'наш незалитый шаг — не база');
  assert.equal(t.get('b.php').oid, blob(e2, 'b.php'));
  assert.ok(!t.has('c.php'), 'удалён коммитом синхронизации — в базе нет');
  assert.equal(t.get('d.php').oid, blob(e3, 'd.php'));
  assert.equal(t.get('.claude/CLAUDE.md').mode, '100644');
  assert.deepEqual([...baseTree(dir, { base: first, overlay: new Map() }).keys()].sort(), ['.claude/CLAUDE.md', 'a.php', 'b.php', 'c.php']);
});

test('entryBase: коммит плана и синхронизации не связаны — база из плана, коммит синхронизации — наложение', () => {
  const dir = kitRepo();
  const info = kitInfo(dir);
  git(dir, 'checkout', '-q', '-b', 'side');
  writeFiles(dir, { 'side.php': 's' });
  const side = commit(dir, '9.9: в стороне');
  git(dir, 'checkout', '-q', '-');
  writeFiles(dir, { 'a.php': '2' });
  const entry = commit(dir, ENTRY);
  fs.writeFileSync(path.join(dir, 'plan.md'), plan([side]));
  commit(dir, '1.1а: план');
  const r = entryBase(dir, info, 'прод');
  assert.equal(r.base, side);
  assert.deepEqual(overlayOf(r), [['a.php', entry]]);
  assert.match(r.source, /поверх — 1 коммит синхронизации/);
});

test('entryBase: учитываются только коммиты синхронизации своего окружения — «Дев» не наложение для прода и наоборот', () => {
  const dir = kitRepo();
  const info = kitInfo(dir);
  const first = git(dir, 'rev-parse', 'HEAD').trim();
  writeFiles(dir, { 'a.php': '2' });
  const dev = commit(dir, 'Дев: изменения без kit на 2026-10-29 (2 файла)');
  assert.deepEqual(overlayOf(entryBase(dir, info, 'прод')), [], 'коммит синхронизации с дева — не в счёт для прода');
  assert.equal(entryBase(dir, info, 'прод').base, first);
  assert.deepEqual(overlayOf(entryBase(dir, info, 'дев')), [['a.php', dev]]);
  writeFiles(dir, { 'a.php': '3' });
  const prodEntry = commit(dir, ENTRY);
  assert.deepEqual(overlayOf(entryBase(dir, info, 'прод')), [['a.php', prodEntry]]);
  assert.deepEqual(overlayOf(entryBase(dir, info, 'дев')), [['a.php', dev]], 'коммит синхронизации с прода — не в счёт для дева');
  // «Залито на прод» важнее чужого коммита синхронизации
  writeFiles(dir, { 'a.php': '4' });
  const step = commit(dir, '1.1: правка');
  fs.writeFileSync(path.join(dir, 'plan.md'), plan([step.slice(0, 9)]));
  commit(dir, '1.1а: план');
  writeFiles(dir, { 'a.php': '5' });
  commit(dir, 'Дев: изменения без kit на 2026-10-30 (1 файл)');
  const r = entryBase(dir, info, 'прод');
  assert.equal(r.base, step);
  assert.deepEqual(overlayOf(r), [], 'коммит синхронизации дева после заливки прода — не наложение');
  assert.equal(r.source, '«Залито на прод» в plan.md');
});

test('entryBase: «Claude по SSH» — строка без хеша ищется по ID шага; без SSH пропускается', () => {
  const files = (mode) => ({ '.claude/CLAUDE.md': paramsMd({ ...PARAMS, 'Выкладка': mode }), 'a.php': '1' });
  const dir = gitRepo(files('Claude по SSH'));
  writeFiles(dir, { 'a.php': '2' });
  const step = commit(dir, '1.1: правка');
  fs.writeFileSync(path.join(dir, 'plan.md'), plan(['']));
  commit(dir, '1.1а: план');
  const ssh = entryBase(dir, kitInfo(dir), 'прод');
  assert.equal(ssh.base, step);
  assert.equal(ssh.source, '«Залито на прод» в plan.md');

  const manual = gitRepo(files('вручную'));
  writeFiles(manual, { 'a.php': '2' });
  commit(manual, '1.1: правка');
  fs.writeFileSync(path.join(manual, 'plan.md'), plan(['']));
  commit(manual, '1.1а: план');
  const r = entryBase(manual, kitInfo(manual), 'прод');
  assert.equal(r.base, git(manual, 'rev-list', '--max-parents=0', 'HEAD').trim());
  assert.equal(r.source, 'первый коммит репозитория');
});

test('entryBase: хеш плана, которого нет в репозитории, не в счёт — с пометкой', () => {
  const dir = kitRepo();
  const info = kitInfo(dir);
  const first = git(dir, 'rev-parse', 'HEAD').trim();
  fs.writeFileSync(path.join(dir, 'plan.md'), plan(['deadbeef0']));
  commit(dir, '1.1а: план');
  const r = entryBase(dir, info, 'прод');
  assert.equal(r.base, first);
  assert.match(r.source, /первый коммит репозитория/);
  assert.match(r.source, /не найден/);
  writeFiles(dir, { 'a.php': '2' });
  const entry = commit(dir, ENTRY);
  const r2 = entryBase(dir, info, 'прод');
  assert.equal(r2.base, first);
  assert.deepEqual(overlayOf(r2), [['a.php', entry]]);
  assert.match(r2.source, /не найден.*; поверх — 1 коммит синхронизации$/);
});

test('entryBase: не git и пустой репозиторий — error', () => {
  const dir = makeProject({ '.claude/CLAUDE.md': paramsMd(PARAMS) });
  assert.ok(entryBase(dir, kitInfo(dir), 'прод').error);
  git(dir, 'init', '-q');
  assert.ok(entryBase(dir, kitInfo(dir), 'прод').error);
});

test('skipTake: архивы и бэкапы без регистра, предел 10 МБ — включительно проходит, на байт больше — нет', () => {
  for (const n of ['_old.back', '_old.back1.php', 'dir/_X.BACK2', 'a/b/_site_back.zip', 'x_back_2024.ZIP', 'site.tar.gz', 'site.tar.gz.1', 'a.zip',
    'a.RAR', 'a.7z', 'a.tar', 'a.gz', 'dump.SQL', 'a.bak', 'д/копия сайта.zip', 'win\\a.zip',
    // М-7 (48.11а): ещё архивы и бэкапы — без регистра
    'site.tgz', 'a.TGZ', 'site.tar.bz2', 'a.bz2', 'site.tar.xz', 'a.XZ', 'index.php.old', 'b/x.OLD', 'index.php.orig', 'a.Orig',
    // Р-90в (48.12а): копии стилей и кода — расширение на «_», «-orig» в конце, «.orig» с чем угодно после (без регистра)
    'local/style.cs_', 'a.PH_', 'b/x.js_', 'x._', '.htaccess_', 'style.css-orig', 'index-orig', 'a.b-ORIG', 'x.orig2', 'x.orig.php',
    // Р-91 (М-1): «.orig» — отдельной частью имени
    'S.ORIG_1', 'a.orig.css', 'a.css.orig2', 'b/c.Orig-1']) {
    assert.equal(skipTake(n, 10), 'архив', n);
  }
  for (const n of ['index.php', 'upload/a.jpg', 'backup.php', 'a/zip', 'a/sql/x.php', 'bak', 'a.zipx', 'x/back.php',
    'old.php', 'origin.php', 'a.older', 'xz.php', 'a.tgz.php', 'old/x.php', 'my_file_', 'x_.php', 'a_/b.php', 'a-origin.php', 'orig', 'origami.css',
    'a-orig/x.php', 'a.original', 'logo.original.png', 'photo.Original.JPG', 'jquery.origin.js', 'x.origami.css', 'orig.css']) assert.equal(skipTake(n, 10), null, n);
  assert.equal(skipTake('big.bin', FILE_LIMIT), null);
  assert.equal(skipTake('big.bin', FILE_LIMIT + 1), 'больше 10 МБ');
  assert.equal(skipTake('a.zip', FILE_LIMIT + 1), 'архив', 'маска — раньше размера');
  assert.equal(skipTake('big.bin', undefined), null, 'размер неизвестен — только маски');
  assert.equal(skipTake('big.bin', NaN), null);
  assert.equal(skipTake('a.zip', NaN), 'архив');
  assert.equal(skipTake('a/_dir.back/index.php', 10), null, 'маска — только по имени файла');
});

test('oursPaths: первый коммит и коммиты синхронизации не считаются, слияния — тоже; пути с пробелом, кириллицей и кавычкой', () => {
  const dir = kitRepo({ 'first.php': '1' });
  assert.deepEqual([...oursPaths(dir)], [], 'только первый коммит');
  writeFiles(dir, { 'a.php': '2', "д/с пробелом 'x'.php": 'n' });
  commit(dir, '1.1: правка');
  writeFiles(dir, { 'entry.php': 'e', 'a.php': 'entry' });
  commit(dir, ENTRY);
  writeFiles(dir, { 'first.php': '2' });
  commit(dir, '1.2: ещё');
  fs.unlinkSync(path.join(dir, 'first.php'));
  commit(dir, '1.3: удалили');
  assert.deepEqual([...oursPaths(dir)].sort(), ['a.php', "д/с пробелом 'x'.php", 'first.php'].sort());
  assert.ok(!oursPaths(dir).has('entry.php'));
});

test('oursPaths: ветка с слиянием; пустой репозиторий и не git — пустой Set', () => {
  const dir = kitRepo();
  git(dir, 'checkout', '-q', '-b', 'side');
  writeFiles(dir, { 'side.php': 's' });
  commit(dir, '2.1: в ветке');
  git(dir, 'checkout', '-q', '-');
  writeFiles(dir, { 'main.php': 'm' });
  commit(dir, '2.2: в основной');
  git(dir, 'merge', '-q', '--no-ff', '-m', '2.3: слияние', 'side');
  assert.deepEqual([...oursPaths(dir)].sort(), ['main.php', 'side.php']);
  const empty = makeProject({});
  assert.equal(oursPaths(empty).size, 0);
  git(empty, 'init', '-q');
  assert.equal(oursPaths(empty).size, 0);
});

test('pendingDelete: удалено шагом и нет в HEAD; синхронизацией — нет; вернувшееся — нет', () => {
  const dir = kitRepo({ 'gone.php': '1', 'back.php': '1', 'by-entry.php': '1', 'keep.php': '1', 'д/ста рое.php': '1' });
  fs.unlinkSync(path.join(dir, 'gone.php'));
  fs.unlinkSync(path.join(dir, 'back.php'));
  fs.rmSync(path.join(dir, 'д'), { recursive: true });
  commit(dir, '1.1: удалили');
  fs.unlinkSync(path.join(dir, 'by-entry.php'));
  commit(dir, ENTRY);
  writeFiles(dir, { 'back.php': 'вернули' });
  commit(dir, '1.2: вернули');
  const p = pendingDelete(dir, kitInfo(dir));
  assert.deepEqual([...p].sort(), ['gone.php', 'д/ста рое.php'].sort());
});

test('pendingDelete: «Удалить с сервера» — открытые пункты, закрытые ✅ нет; папки, обратные кавычки, слеши', () => {
  const del = ['| `old/copy/` | старая копия | |', '| /upload/_tmp/** | мусор | |', '| .\\bitrix\\x.php | чужой | |', '| `done.php` | уже | ✅ 2026-10-20, скрипт |',
    '| `half.php` | не вышло | нет |', '| | пустой | |', '| a/b/* | папка | |'].join('\n');
  const dir = kitRepo({ 'plan.md': plan(['deadbeef0'], { del }) });
  const p = pendingDelete(dir, kitInfo(dir));
  assert.deepEqual([...p].sort(), ['a/b/', 'bitrix/x.php', 'half.php', 'old/copy/', 'upload/_tmp/'].sort());
  // нет колонки «Удалён» — открыты все
  const dir2 = kitRepo({ 'plan.md': plan(['deadbeef0'], { del: '| `x.php` | ✅ почему |', delHead: '| Путь | Почему |\n|---|---|' }) });
  assert.deepEqual([...pendingDelete(dir2, kitInfo(dir2))], ['x.php']);
  // нет плана или раздела — только git
  const dir3 = kitRepo();
  assert.equal(pendingDelete(dir3, kitInfo(dir3)).size, 0);
  fs.writeFileSync(path.join(dir3, 'plan.md'), '# Выкладка\n\n## Залито на прод\n');
  assert.equal(pendingDelete(dir3, kitInfo(dir3)).size, 0);
});

test('inPending: точное совпадение и «внутри записи папки», с учётом регистра', () => {
  const p = new Set(['a.php', 'old/copy/', 'Dir/']);
  assert.ok(inPending(p, 'a.php'));
  assert.ok(inPending(p, 'old/copy/x/y.php'));
  assert.ok(inPending(p, 'Dir/z'));
  assert.ok(!inPending(p, 'dir/z'));
  assert.ok(!inPending(p, 'old/copy2/x.php'));
  assert.ok(!inPending(p, 'old/copy'));
  assert.ok(!inPending(p, 'A.php'));
  assert.ok(!inPending(new Set(), 'a.php'));
});

test('entrySubject и summaryLine: склонение; нечего — «прод совпадает с git»; доработки, не забранное и ждущее удаления — отдельно', () => {
  const word = { 0: 'файлов', 1: 'файл', 2: 'файла', 4: 'файла', 5: 'файлов', 11: 'файлов', 12: 'файлов', 14: 'файлов', 20: 'файлов', 21: 'файл',
    22: 'файла', 25: 'файлов', 101: 'файл', 111: 'файлов', 112: 'файлов', 114: 'файлов', 121: 'файл' };
  for (const [n, w] of Object.entries(word)) assert.equal(entrySubject('прод', '2026-10-29', Number(n)), `Прод: изменения без kit на 2026-10-29 (${n} ${w})`);
  assert.equal(entrySubject('дев', '2026-10-29', 3), 'Дев: изменения без kit на 2026-10-29 (3 файла)');
  assert.ok(ENTRY_RE.test(entrySubject('прод', 'd', 1)) && ENTRY_RE.test(entrySubject('дев', 'd', 1)));

  assert.equal(summaryLine({ env: 'прод', changed: [], added: [], removed: [], ours: [], skipped: [], waiting: [] }), '[kit] Синхронизация с продом: прод совпадает с git.');
  assert.equal(summaryLine({ env: 'прод' }), '[kit] Синхронизация с продом: прод совпадает с git.');
  assert.equal(summaryLine({ env: 'дев' }), '[kit] Синхронизация с девом: дев совпадает с git.');

  const only = summaryLine({ env: 'прод', changed: ['a.php', 'b.php', 'c.php'], added: ['n.php'] });
  assert.equal(only.startsWith('[kit] Синхронизация с продом: '), true);
  assert.match(only, /изменено 3, добавлено 1, удалено 0/);
  assert.ok(!only.includes('\n'));
  assert.ok(!/доработ|не забрано|удален/i.test(only.replace(/удалено 0/, '')), 'пустые части не выводятся: ' + only);
  const nulls = { env: 'прод', changed: null, added: null, removed: 5, ours: 'x', skipped: {}, waiting: undefined };
  assert.equal(summaryLine(nulls), '[kit] Синхронизация с продом: прод совпадает с git.', 'null и не-массив — как пустой массив');
  assert.match(summaryLine({ ...nulls, added: ['n'], ours: null }), /изменено 0, добавлено 1, удалено 0/);
  assert.equal(summaryLine(), '[kit] Синхронизация с продом: прод совпадает с git.');
  assert.match(summaryLine({ env: 'дев', removed: ['x'] }), /^\[kit\] Синхронизация с девом: .*изменено 0, добавлено 0, удалено 1/);

  const full = summaryLine({ env: 'прод', changed: ['a.php'], ours: ['a.php'], skipped: [{ path: 'x.zip', why: 'архив' }, { path: 'big.bin', why: 'больше 10 МБ' }],
    waiting: ['old.php'] });
  assert.ok(!full.includes('\n'));
  const iOurs = full.indexOf('доработ');
  const iSkip = full.indexOf('x.zip (архив)');
  const iWait = full.indexOf('old.php');
  assert.ok(iOurs > 0 && iSkip > iOurs && iWait > iSkip, full);
  assert.match(full, /big\.bin \(больше 10 МБ\)/);
  assert.match(full, /ждёт удаления с сервера/i);
  assert.match(full, /не забрано/i);
});

test('summaryLine: merged — «Совмещено с нашими незакоммиченными правками» после доработок; только оно — числа нулевые, не «совпадает»', () => {
  const PART = 'Совмещено с нашими незакоммиченными правками — проверьте в панели изменений: ';
  assert.equal(summaryLine({ env: 'прод', merged: ['a.php', 'b.php'] }),
    '[kit] Синхронизация с продом: файлов без kit: изменено 0, добавлено 0, удалено 0. ' + PART + 'a.php, b.php.');
  assert.equal(summaryLine({ env: 'прод', merged: [] }), '[kit] Синхронизация с продом: прод совпадает с git.');
  const full = summaryLine({ env: 'дев', changed: ['x.php'], ours: ['x.php'], merged: ['m.php'], skipped: [{ path: 'a.zip', why: 'архив' }] });
  const iOurs = full.indexOf('доработ');
  const iMerged = full.indexOf('Совмещено');
  const iSkip = full.indexOf('Не забрано');
  assert.ok(iOurs > 0 && iMerged > iOurs && iSkip > iMerged, full);
  assert.match(full, /^\[kit\] Синхронизация с девом: файлов без kit: изменено 1/);
});

test('summaryLine: conflicts (Р-37) — «Не совместилось само — вопрос ниже»; одни конфликты — не «совпадает»', () => {
  assert.equal(summaryLine({ env: 'прод', conflicts: ['a.php', 'b.php'] }),
    '[kit] Синхронизация с продом: файлов без kit: изменено 0, добавлено 0, удалено 0. Не совместилось само — вопрос ниже: a.php, b.php.');
  assert.equal(summaryLine({ env: 'дев', conflicts: ['a.php'] }),
    '[kit] Синхронизация с девом: файлов без kit: изменено 0, добавлено 0, удалено 0. Не совместилось само — вопрос ниже: a.php.');
  assert.equal(summaryLine({ env: 'прод', conflicts: [] }), '[kit] Синхронизация с продом: прод совпадает с git.');
  const full = summaryLine({ env: 'прод', changed: ['x.php'], merged: ['m.php'], conflicts: ['c.php'], skipped: [{ path: 'a.zip', why: 'архив' }] });
  const iMerged = full.indexOf('Совмещено');
  const iConf = full.indexOf('Не совместилось');
  const iSkip = full.indexOf('Не забрано');
  assert.ok(iMerged > 0 && iConf > iMerged && iSkip > iConf, full);
  const many = summaryLine({ env: 'прод', conflicts: Array.from({ length: 12 }, (_, i) => `c${i}.php`) });
  assert.match(many, /c9\.php и ещё 2\.$/);
});

test('summaryLine: conflictsAhead (--check, Р-39) — «Не совместится само — вопрос задаст синхронизация в основной папке»; одни — не «совпадает»', () => {
  assert.equal(summaryLine({ env: 'прод', conflictsAhead: ['a.php'] }),
    '[kit] Синхронизация с продом: файлов без kit: изменено 0, добавлено 0, удалено 0. Не совместится само — вопрос задаст синхронизация в основной папке: a.php.');
  assert.equal(summaryLine({ env: 'прод', conflictsAhead: [] }), '[kit] Синхронизация с продом: прод совпадает с git.');
  const full = summaryLine({ env: 'прод', changed: ['x.php'], conflictsAhead: ['c.php'], skipped: [{ path: 'd', why: 'у нас на этом месте папка' }] });
  assert.ok(full.indexOf('Не совместится') > 0 && full.indexOf('Не забрано') > full.indexOf('Не совместится'), full);
});

// .idea/watcherTasks.xml PhpStorm: задачи по образцу настоящего файла.
const task = (attrs, ext, extra = '') => `    <TaskOptions${attrs}>\n      <option name="arguments" value="$FileName$" />\n` +
  (ext === null ? '' : `      <option name="fileExtension" value="${ext}" />\n`) + `      <option name="name" value="W" />\n${extra}      <envs />\n    </TaskOptions>\n`;
const watchers = (...tasks) => '<?xml version="1.0" encoding="UTF-8"?>\n<project version="4">\n  <component name="ProjectTasksOptions">\n' +
  tasks.join('') + '  </component>\n</project>\n';

test('watcherExts: включённые задачи (isEnabled="true" или без него), без точки и нижним регистром; выключенные — нет; нет файла или не разобран — пусто', () => {
  const dir = makeProject({});
  assert.deepEqual([...watcherExts(dir)], [], 'нет файла');
  writeFiles(dir, { '.idea/watcherTasks.xml': watchers(task(' isEnabled="true"', 'scss'), task(' isEnabled="false"', 'less'), task('', '.JS'),
    task(' isEnabled="true"', null), task(' isEnabled="true"', ' Ts ')) });
  assert.deepEqual([...watcherExts(dir)].sort(), ['js', 'scss', 'ts']);
  writeFiles(dir, { '.idea/watcherTasks.xml': '\uFEFF' + watchers('    <TaskOptions isEnabled="true" />\n', task(' isEnabled="true"', 'styl')) });
  assert.deepEqual([...watcherExts(dir)], ['styl'], 'самозакрытая задача не съедает следующую; BOM не мешает');
  writeFiles(dir, { '.idea/watcherTasks.xml': '<project><component name="ProjectTasksOptions"><TaskOptions isEnabled="true"><option name="fileExt' });
  assert.deepEqual([...watcherExts(dir)], [], 'обрезанный файл');
  writeFiles(dir, { '.idea/watcherTasks.xml': 'не xml' });
  assert.deepEqual([...watcherExts(dir)], []);
});

test('mergeVersions: сошлось — результат; правки пересекаются — конфликт; базы нет — пустой файл; временная папка убирается', () => {
  const B = (s) => Buffer.from(s);
  const base = B('l1\nl2\nl3\nl4\nl5\n');
  const made = [];
  const mk = fs.mkdtempSync;
  fs.mkdtempSync = (...a) => {
    const d = mk(...a);
    made.push(d);
    return d;
  };
  try {
    const ok = mergeVersions({ ours: B('L1\nl2\nl3\nl4\nl5\n'), base, theirs: B('l1\nl2\nl3\nl4\nL5\n') });
    assert.deepEqual(ok, { result: B('L1\nl2\nl3\nl4\nL5\n') });
    const bad = mergeVersions({ ours: B('наша\nl2\nl3\nl4\nl5\n'), base, theirs: B('сервер\nl2\nl3\nl4\nl5\n') });
    assert.deepEqual(bad, { conflict: 'правки пересекаются' });
    assert.deepEqual(mergeVersions({ ours: B('x\n'), base: null, theirs: B('x\n') }), { result: B('x\n') }, 'добавлен одинаково у обоих');
    assert.deepEqual(mergeVersions({ ours: B('x\n'), base: null, theirs: B('y\n') }), { conflict: 'правки пересекаются' });
  } finally {
    fs.mkdtempSync = mk;
  }
  assert.equal(made.length, 4);
  for (const d of made) {
    assert.ok(path.basename(d).startsWith('kit-merge-'), d);
    assert.ok(!fs.existsSync(d), 'временная папка убрана: ' + d);
  }
});

test('mergeVersions: CRLF → LF до совмещения, результат — в стиле нашей версии; удалён с одной стороны; NUL — двоичный, без merge-file', () => {
  const B = (s) => Buffer.from(s);
  const base = B('l1\nl2\nl3\nl4\nl5\n');
  assert.deepEqual(mergeVersions({ ours: B('L1\r\nl2\r\nl3\r\nl4\r\nl5\r\n'), base, theirs: B('l1\nl2\nl3\nl4\nL5\n') }),
    { result: B('L1\r\nl2\r\nl3\r\nl4\r\nL5\r\n') }, 'наша с CRLF — результат с CRLF');
  assert.deepEqual(mergeVersions({ ours: B('L1\nl2\nl3\nl4\nl5\n'), base: B('l1\r\nl2\r\nl3\r\nl4\r\nl5\r\n'), theirs: B('l1\r\nl2\r\nl3\r\nl4\r\nL5\r\n') }),
    { result: B('L1\nl2\nl3\nl4\nL5\n') }, 'сервер с CRLF, наша с LF — результат с LF, без ложного конфликта');
  assert.deepEqual(mergeVersions({ ours: null, base, theirs: B('x\n') }), { conflict: 'удалён у нас, изменён на сервере' });
  assert.deepEqual(mergeVersions({ ours: B('x\n'), base, theirs: null }), { conflict: 'изменён у нас, удалён на сервере' });
  assert.deepEqual(mergeVersions({ ours: null, base, theirs: null }), { result: null }, 'удалён у обоих — совмещать нечего');
  const made = [];
  const mk = fs.mkdtempSync;
  fs.mkdtempSync = (...a) => {
    made.push(a);
    return mk(...a);
  };
  try {
    for (const v of [{ ours: B('a\0b'), base, theirs: B('x\n') }, { ours: B('x\n'), base: B('\0'), theirs: B('y\n') }, { ours: B('x\n'), base, theirs: B('\0') }]) {
      assert.deepEqual(mergeVersions(v), { conflict: 'двоичный файл' });
    }
  } finally {
    fs.mkdtempSync = mk;
  }
  assert.equal(made.length, 0, 'двоичный файл — без временной папки и merge-file');
});

test('summaryLine: не больше 10 путей в части, дальше «и ещё N»; управляющие символы заменяются', () => {
  const many = Array.from({ length: 13 }, (_, i) => `f${i}.php`);
  const line = summaryLine({ env: 'прод', changed: many, ours: many, waiting: many });
  assert.ok(line.includes('f9.php') && !line.includes('f10.php'));
  assert.equal((line.match(/и ещё 3/g) || []).length, 2);
  const exactly = summaryLine({ env: 'прод', changed: ['a'], ours: many.slice(0, 10) });
  assert.ok(!exactly.includes('и ещё'));
  const bad = summaryLine({ env: 'прод', changed: ['a'], ours: ['x\ny\r\tz\u0000.php'], skipped: [{ path: 'q\nw.zip', why: 'архив' }] });
  assert.ok(!/[\u0000-\u001f]/.test(bad), JSON.stringify(bad));
  assert.match(bad, /x.y.+z.+\.php/);
});

test('отметка (48.7): только named и pending; старый файл с sessions читается без ошибки, при записи поле пропадает', () => {
  const dir = makeProject({});
  const NO = { absent: [], code: [], taken: [] }; // Р-91 (В-2), Р-92: ответов нет
  const empty = { named: [], pending: [], answered: NO };
  assert.deepEqual(readMark(dir), empty, 'файла нет');
  writeMark(dir, { named: ['x.zip'], pending: ['old.php'], sessions: { A: { at: new Date().toISOString(), result: 'need' } } });
  assert.deepEqual(readMark(dir), { named: ['x.zip'], pending: [{ path: 'old.php' }], answered: NO }, 'строка — md5 неизвестен');
  const file = path.join(dir, MARK_FILE);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { named: ['x.zip'], pending: ['old.php'] }, 'sessions не пишется');

  // файл первой редакции (с записями сессий) — читается, при записи sessions пропадает
  fs.writeFileSync(file, JSON.stringify({ sessions: { s1: { at: new Date().toISOString(), result: 'done', commit: 'abc1234' }, s2: { at: 'x', result: 'need' } },
    named: ['a.zip'], pending: ['p.php'] }));
  const old = readMark(dir);
  assert.deepEqual(old, { named: ['a.zip'], pending: [{ path: 'p.php' }], answered: NO });
  writeMark(dir, { ...old, pending: [] });
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify({ named: ['a.zip'], pending: [] }, null, 2) + '\n');

  // файл — UTF-8 без BOM, LF
  const raw = fs.readFileSync(file);
  assert.notEqual(raw[0], 0xef);
  assert.ok(!raw.includes(13));
  assert.equal(raw[raw.length - 1], 10);

  // битый файл — пустая отметка; запись после него работает
  fs.writeFileSync(file, '{ не json');
  assert.deepEqual(readMark(dir), empty);
  writeMark(dir, { named: [], pending: ['n.php'] });
  assert.deepEqual(readMark(dir), { named: [], pending: [{ path: 'n.php' }], answered: NO });
});

test('отметка (Р-57): элемент pending — { path, md5 }: md5 записанного (md5NoCr), null — синхронизация файл удаляет; строка первой редакции — md5 неизвестен; битые элементы отброшены', () => {
  const dir = makeProject({});
  const file = path.join(dir, MARK_FILE);
  const h = md5('a2' + String.fromCharCode(10));
  writeMark(dir, { named: [], pending: [{ path: 'a.php', md5: h }, { path: 'gone.php', md5: null }, 'old.php', { path: 'x.php' }] });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).pending,
    [{ path: 'a.php', md5: h }, { path: 'gone.php', md5: null }, 'old.php', 'x.php'], 'md5 неизвестен — строкой, как в первой редакции');
  assert.deepEqual(readMark(dir).pending, [{ path: 'a.php', md5: h }, { path: 'gone.php', md5: null }, { path: 'old.php' }, { path: 'x.php' }]);
  fs.writeFileSync(file, JSON.stringify({ named: [], pending: [{ path: 'a.php', md5: 5 }, { md5: h }, null, 7, { path: 3 }, [], { path: 'b.php', md5: 'abc' }] }));
  assert.deepEqual(readMark(dir).pending, [{ path: 'a.php' }, { path: 'b.php', md5: 'abc' }], 'md5 не строка и не null — неизвестен; без пути — отброшен');
  // Р-85: пометка разбора скачанного по FTP (ftp: true) сохраняется при чтении и записи; не true — пометки нет
  writeMark(dir, { named: [], pending: [{ path: 'n.php', md5: h, ftp: true }, { path: 'a.php', md5: h, ftp: 'да' }, { path: 'x.php', ftp: true }] });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).pending, [{ path: 'n.php', md5: h, ftp: true }, { path: 'a.php', md5: h }, 'x.php']);
  assert.deepEqual(readMark(dir).pending, [{ path: 'n.php', md5: h, ftp: true }, { path: 'a.php', md5: h }, { path: 'x.php' }]);
});

test('отметка (Р-91, В-2): answered — ответы «Оставить у нас» (absent), «Не забирать» (code) и «Забрать» (taken, Р-92) отдельно от named; в файле — только непустые; старая отметка без answered читается', () => {
  const dir = makeProject({});
  const file = path.join(dir, MARK_FILE);
  writeMark(dir, { named: ['a.md'], pending: [], answered: { absent: ['a.md'], code: ['x/i.php'], taken: ['y/n.php'] } });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { named: ['a.md'], pending: [], answered: { absent: ['a.md'], code: ['x/i.php'], taken: ['y/n.php'] } });
  assert.deepEqual(readMark(dir).answered, { absent: ['a.md'], code: ['x/i.php'], taken: ['y/n.php'] });
  writeMark(dir, { ...readMark(dir), answered: { absent: [], code: [], taken: [] } });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { named: ['a.md'], pending: [] }, 'пустые ответы не пишутся — файл как в 3.4.0');
  fs.writeFileSync(file, JSON.stringify({ named: ['b.zip'], pending: [] }));
  assert.deepEqual(readMark(dir), { named: ['b.zip'], pending: [], answered: { absent: [], code: [], taken: [] } }, 'отметка 3.4.0');
  fs.writeFileSync(file, JSON.stringify({ named: [], pending: [], answered: { absent: ['a', 5, null], code: 'x', taken: [{}, 'n.php'] } }));
  assert.deepEqual(readMark(dir).answered, { absent: ['a'], code: [], taken: ['n.php'] }, 'не строки и не массив — отброшены');
  fs.writeFileSync(file, JSON.stringify({ named: [], pending: [], answered: [1] }));
  assert.deepEqual(readMark(dir).answered, { absent: [], code: [], taken: [] });
});

// Р-93 (48.12б): отметка — рабочий файл kit, как .kit/inbox.jsonl: не в git. .gitignore проекта её не исключает —
// writeMark дописывает строку в info/exclude общего каталога git, один раз.
const EXCLUDE_LINE = '/.kit/prod.json';
const excludeOf = (dir) => {
  const f = path.join(dir, '.git', 'info', 'exclude');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
};
const lineCount = (text) => (text || '').split('\n').filter((l) => l.trim() === EXCLUDE_LINE).length;

test('prod: отметка .kit/prod.json; .gitignore её не исключает - строка в info/exclude с .kit/prod.json; отметки нет в git status; повтор строку не дублирует', () => {
  const dir = gitRepo({ '.gitignore': '/.idea/\n', 'a.php': '1' });
  fs.mkdirSync(path.join(dir, '.git', 'info'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.git', 'info', 'exclude'), '# свои строки'); // без перевода строки в конце
  writeMark(dir, { named: ['x.zip'], pending: [] });
  assert.deepEqual(readMark(dir).named, ['x.zip'], 'отметка записана');
  assert.ok(fs.existsSync(path.join(dir, '.kit', 'prod.json')), 'отметка - в .kit/prod.json');
  assert.ok(!fs.existsSync(path.join(dir, '.claude', 'kit-prod.json')), 'старый путь не пишется');
  assert.equal(git(dir, 'status', '--porcelain', '-uall'), '', 'отметки нет в git status');
  assert.equal(excludeOf(dir), '# свои строки\n' + EXCLUDE_LINE + '\n', 'перевод строки перед строкой, свои строки целы');
  writeMark(dir, { named: [], pending: [] });
  assert.equal(lineCount(excludeOf(dir)), 1, 'второй запуск строку не дублирует');
});

test('отметка (Р-93): нет info/exclude — файл создаётся; .gitignore отменяет исключение («!») — строка всё равно одна', () => {
  const dir = gitRepo({ '.gitignore': '/.kit/*\n!/.kit/prod.json\n', 'a.php': '1' });
  fs.rmSync(path.join(dir, '.git', 'info'), { recursive: true, force: true });
  writeMark(dir, { named: [], pending: [] });
  assert.equal(excludeOf(dir), EXCLUDE_LINE + '\n');
  writeMark(dir, { named: [], pending: [] });
  writeMark(dir, { named: [], pending: [] });
  assert.equal(excludeOf(dir), EXCLUDE_LINE + '\n', 'строка не дублируется, даже если git её не слушает');
});

test('отметка (Р-93): .gitignore уже исключает .kit/prod.json — info/exclude не меняется; не git — отметка пишется без ошибки', () => {
  const dir = gitRepo({ '.gitignore': '/.kit/prod.json\n', 'a.php': '1' });
  const before = excludeOf(dir);
  writeMark(dir, { named: [], pending: [] });
  assert.equal(excludeOf(dir), before, 'info/exclude как был');
  assert.equal(git(dir, 'status', '--porcelain', '-uall'), '');
  const plain = makeProject({});
  writeMark(plain, { named: ['a.zip'], pending: [] });
  assert.deepEqual(readMark(plain).named, ['a.zip']);
  assert.ok(!fs.existsSync(path.join(plain, '.git')), 'git не создан');
});

test('отметка (Р-93): из связанного worktree — строка в info/exclude общего каталога git (--git-common-dir)', () => {
  const main = gitRepo({ '.gitignore': '/.idea/\n', 'a.php': '1' });
  const wt = path.join(makeProject({}), 'w');
  git(main, 'worktree', 'add', '-q', wt);
  writeMark(wt, { named: [], pending: [] });
  assert.equal(lineCount(excludeOf(main)), 1, 'строка в общем info/exclude');
  assert.equal(git(wt, 'status', '--porcelain', '-uall'), '', 'отметки нет в git status worktree');
});

test('отметка (Р-93): ошибка записи info/exclude — молча, отметка записана', () => {
  const dir = gitRepo({ '.gitignore': '/.idea/\n', 'a.php': '1' });
  const info = path.join(dir, '.git', 'info');
  fs.rmSync(info, { recursive: true, force: true });
  fs.writeFileSync(info, 'не папка'); // info — файл: info/exclude не записать
  writeMark(dir, { named: ['y.zip'], pending: [] });
  assert.deepEqual(readMark(dir).named, ['y.zip']);
  assert.equal(fs.readFileSync(info, 'utf8'), 'не папка');
});

test('fingerprint (Р-91, В-1): 8 знаков md5 отсортированного списка путей — порядок не важен, другой список — другой отпечаток', () => {
  const a = prod.fingerprint(['x/index.php', 'README.md']);
  assert.match(a, /^[0-9a-f]{8}$/);
  assert.equal(prod.fingerprint(['README.md', 'x/index.php']), a);
  assert.equal(a, md5('README.md\0x/index.php').slice(0, 8));
  assert.notEqual(prod.fingerprint(['README.md']), a);
  assert.notEqual(prod.fingerprint(['README.md', 'x/index.php', 'y/new.php']), a);
});

// .idea/deployment.xml: сервер по умолчанию alpha с исключениями (Excluded Paths), у другого сервера — свои.
const DEPLOYMENT = (alpha, beta = []) => '<?xml version="1.0" encoding="UTF-8"?>\n<project version="4">\n' +
  '  <component name="PublishConfigData" autoUpload="Always" serverName="alpha">\n    <serverData>\n' +
  [['alpha', alpha], ['beta', beta]].map(([name, list]) => `      <paths name="${name}">\n        <serverdata>\n          <mappings>\n` +
    '            <mapping deploy="/" local="$PROJECT_DIR$" web="/" />\n          </mappings>\n          <excludedPaths>\n' +
    list.map((p) => `            <excludedPath local="true" path="$PROJECT_DIR$/${p}" />\n`).join('') +
    '            <excludedPath path="/upload" />\n          </excludedPaths>\n        </serverdata>\n      </paths>\n').join('') +
  '    </serverData>\n  </component>\n</project>\n';

test('syncRules (Р-83): вне синхронизации — правила выкладки, .gitignore и .gitattributes в любой папке, исключённое у сервера автозаливки PhpStorm', () => {
  const { matchRules } = require('../plugins/kit/scripts/lib/paths');
  const dir = makeProject({ '.claude/CLAUDE.md': paramsMd({ ...PARAMS, 'Не выкладывать': '/dist' }) });
  const off = (p) => !!matchRules(p, prod.syncRules(dir, kitInfo(dir)));
  const always = ['.gitignore', 'sub/deep/.gitignore', '.gitattributes', 'a/.GITATTRIBUTES', 'dist/app.js', '.claude/x.md', '.kit/progress.md', '.kit/scripts/01-x.php',
    '.kit/prod.json', '.idea/w.xml', 'kit-exec.php'];
  for (const p of always) assert.ok(off(p), p);
  const site = ['a.php', 'src/scss/s.scss', 'gulpfile.js', '.gitignore.php', 'x.gitignore', '.htaccess', 'gitignore', 'local/.gitkeep'];
  for (const p of site) assert.ok(!off(p), 'нет deployment.xml — исключений нет: ' + p);
  // исключения сервера по умолчанию — путь сам и всё внутри, без регистра; удалённые (без local) и другого сервера — не в счёт
  writeFiles(dir, { '.idea/deployment.xml': DEPLOYMENT(['src/scss', 'gulpfile.js'], ['other']) });
  for (const p of [...always, 'src/scss/s.scss', 'SRC/Scss/a/b.scss', 'gulpfile.js']) assert.ok(off(p), p);
  for (const p of ['a.php', 'src/js/app.js', 'src/scss2/a.php', 'gulpfile.js.map', 'other/x.php', 'upload/a.jpg', '.htaccess']) assert.ok(!off(p), p);
  assert.equal(prod.ideaKeep(dir, kitInfo(dir))('src/scss/s.scss'), false, 'не «Claude по SSH» — удалять не мешает: путь и так вне синхронизации');
  // Р-88: «Claude по SSH» — исключённое в PhpStorm сверяется как файлы сайта (его заливает ssh-deploy.js), но у нас не удаляется
  writeFiles(dir, { '.claude/CLAUDE.md': paramsMd({ ...PARAMS, 'Выкладка': 'Claude по SSH', 'Не выкладывать': '/dist' }) });
  for (const p of always) assert.ok(off(p), 'Claude по SSH: ' + p);
  for (const p of ['src/scss/s.scss', 'gulpfile.js', 'a.php']) assert.ok(!off(p), 'Claude по SSH: ' + p);
  const keep = prod.ideaKeep(dir, kitInfo(dir));
  for (const p of ['src/scss/s.scss', 'SRC/Scss/a/b.scss', 'gulpfile.js']) assert.equal(keep(p), true, p);
  for (const p of ['a.php', 'src/js/app.js', 'other/x.php', 'gulpfile.js.map']) assert.equal(keep(p), false, p);
});

test('summaryLine (Р-88): kept — «Оставлено у нас: путь (причина)» после «Не забрано, осталось на сервере»; одно kept — не «совпадает»', () => {
  const why = 'нет на сервере — не удалён: исключён в PhpStorm';
  assert.equal(summaryLine({ env: 'прод', changed: ['a.php'], skipped: [{ path: 'x.zip', why: 'архив' }], kept: [{ path: 'b/u.php', why }], waiting: ['w.php'] }),
    '[kit] Синхронизация с продом: файлов без kit: изменено 1, добавлено 0, удалено 0. Не забрано, осталось на сервере: x.zip (архив). ' +
    `Оставлено у нас: b/u.php (${why}). Ждёт удаления с сервера: w.php.`);
  assert.equal(summaryLine({ env: 'прод', kept: [{ path: 'u.php', why }] }),
    `[kit] Синхронизация с продом: файлов без kit: изменено 0, добавлено 0, удалено 0. Оставлено у нас: u.php (${why}).`);
});

test('summaryLine (Р-90а, Р-90б): absent — «Нет на сервере, оставлено у нас», code — «Новый код на сервере, не забран» (без SSH — лежит в рабочей копии), absentAhead (--check) — в числах', () => {
  const head = '[kit] Синхронизация с продом: файлов без kit: ';
  assert.equal(summaryLine({ env: 'прод', changed: ['a.php'], kept: [{ path: 'b/u.php', why: 'исключён' }], absent: ['README.md', 'local/NOTES.md'],
    code: ['x/index.php'], local: [{ path: 'd.sql', why: 'архив' }], waiting: ['w.php'] }),
  head + 'изменено 1, добавлено 0, удалено 0. Оставлено у нас: b/u.php (исключён). Нет на сервере, оставлено у нас: README.md, local/NOTES.md. ' +
    'Новый код на сервере, не забран: x/index.php. Не забрано, лежит в рабочей копии, в git не идёт — удали сам, если не нужен: d.sql (архив). ' +
    'Ждёт удаления с сервера: w.php.');
  assert.equal(summaryLine({ env: 'прод', absent: ['a.php'] }), head + 'изменено 0, добавлено 0, удалено 0. Нет на сервере, оставлено у нас: a.php.');
  assert.equal(summaryLine({ env: 'прод', code: ['x/i.php'], ftp: true }), head + 'изменено 0, добавлено 0, удалено 0. Новый код на сервере, не забран ' +
    '(лежит в рабочей копии, в git не идёт — удали сам, если не нужен): x/i.php. Удалённые на сервере файлы и новые вне перечисленных папок по FTP не видны.');
  assert.equal(summaryLine({ env: 'прод', changed: ['a.php'], absentAhead: 3 }),
    head + 'изменено 1, добавлено 0, удалено 0, нет на сервере: 3 (спросит синхронизация).');
  assert.equal(summaryLine({ env: 'дев', absentAhead: 1 }),
    '[kit] Синхронизация с девом: файлов без kit: изменено 0, добавлено 0, удалено 0, нет на сервере: 1 (спросит синхронизация).', 'одно — не «совпадает»');
  assert.equal(summaryLine({ env: 'прод', absent: [], code: [], absentAhead: 0 }), '[kit] Синхронизация с продом: прод совпадает с git.');
});

test('newCode (Р-90б): код — по расширению и имени без регистра; любой файл в папке корня сайта, которой нет в HEAD; dirOf — эта папка', () => {
  const { ask, dirOf } = prod.newCode(['index.php', 'local/a.php', 'local/img/x.png', '.claude/CLAUDE.md', 'bitrix/templates/t/a.php']);
  const exts = ['php', 'PHP', 'phtml', 'pht', 'PHT', 'phar', 'php3', 'php4', 'php5', 'php6', 'php7', 'Php8', 'inc', 'js', 'MJS', 'cjs', 'py', 'sh', 'pl', 'cgi', 'asp',
    'aspx', 'jsp'];
  for (const p of [...exts.map((e) => 'local/f.' + e), 'a.php', 'local/.htaccess', 'local/.HTACCESS', '.htaccess', 'bitrix/.user.ini', '.User.Ini',
    'x/readme.txt', 'x/img/a.png', 'new/index.html']) assert.equal(ask(p), true, p);
  for (const p of ['local/img/a.png', 'local/s.css', 'robots.txt', 'local/a.json', 'local/x.php9', 'local/x.php2', 'local/a.jsx', 'local/php',
    'local/x.html', 'local/user.ini', 'local/a.js.map', 'bitrix/templates/t/i.png', 'local/new/dir/b.png']) assert.equal(ask(p), false, p);
  assert.equal(dirOf('x/img/a.png'), 'x/');
  assert.equal(dirOf('local/a.js'), null);
  assert.equal(dirOf('a.php'), null);
  assert.equal(ask('Local/a.png'), true, 'папка Local/ — другая, чем local/ (регистр важен, как на сервере)');
});

test('askLines (Р-90а, Р-90б): до 30 строк, «и ещё N»; новая папка — одной строкой; массовое удаление — строка «проверь»; оба вопроса — одним AskUserQuestion', () => {
  const cmds = { del: 'prod-sync.js --delete-ok', keep: 'prod-sync.js --keep-deleted', take: 'prod-sync.js --new-ok', skip: 'prod-sync.js --new-skip' };
  const DEL = 'Удалить у нас (`prod-sync.js --delete-ok`) / Оставить у нас (`prod-sync.js --keep-deleted`) / Отложить';
  const NEW = 'Забрать (`prod-sync.js --new-ok`) / Не забирать (`prod-sync.js --new-skip`) / Отложить';
  assert.deepEqual(prod.askLines({ gone: ['b.md', 'a.md'], cmds }), ['Синхронизация остановлена, ничего не записано:',
    '  нет на сервере, есть у нас в git (2):', '    a.md', '    b.md', 'спроси пользователя: ' + DEL]);
  const gone = Array.from({ length: 35 }, (_, i) => `f/${String(i).padStart(2, '0')}.php`);
  const many = prod.askLines({ gone, mass: { line: 'на сервере нет 35 из 40 файлов сайта — проверь «SSH прод» (/kit:project-init)', ssh: 'SSH прод' }, cmds });
  assert.equal(many[1], '  на сервере нет 35 из 40 файлов сайта — проверь «SSH прод» (/kit:project-init)');
  assert.equal(many[2], '  нет на сервере, есть у нас в git (35):');
  assert.deepEqual(many.slice(3, 33), gone.slice(0, 30).map((p) => '    ' + p));
  assert.equal(many[33], '    и ещё 5');
  assert.equal(many.length, 35);
  // Р-91 (М-2): массово — первым «Отложить» с проверкой SSH и пометкой «(Рекомендую)»
  assert.equal(many[34], 'спроси пользователя: Отложить — проверь «SSH прод» (/kit:project-init) (Рекомендую) / ' +
    'Удалить у нас (`prod-sync.js --delete-ok`) / Оставить у нас (`prod-sync.js --keep-deleted`)');
  const dirOf = (p) => (p.startsWith('x/') ? 'x/' : null);
  const fresh = ['x/index.php', 'local/a.js', 'x/img/1.png', ...Array.from({ length: 10 }, (_, i) => `x/f${i}.css`)];
  const both = prod.askLines({ gone: ['a.md'], fresh, dirOf, cmds });
  assert.deepEqual(both.slice(1), ['  нет на сервере, есть у нас в git (1):', '    a.md', '  новый код и новые папки на сервере (13):', '    local/a.js',
    '    x/ — новая папка (12 файлов): f0.css, f1.css, f2.css, f3.css, f4.css, f5.css, f6.css, f7.css, f8.css, f9.css и ещё 2',
    'спроси пользователя одним AskUserQuestion: по удалённым — ' + DEL + '; по новому коду — ' + NEW + '; два ответа — флаги вместе']);
  assert.equal(prod.askLines({ fresh: ['local/a.js'], dirOf, cmds }).pop(), 'спроси пользователя: ' + NEW);
  // строк больше 30 — «и ещё N» считает файлы
  const lots = Array.from({ length: 31 }, (_, i) => `l/${String(i).padStart(2, '0')}.js`).concat(['x/a.php', 'x/b.php']);
  const cut = prod.askLines({ fresh: lots, dirOf, cmds });
  assert.equal(cut[cut.length - 2], '    и ещё 3');
  assert.equal(cut.length, 1 + 1 + 30 + 1 + 1);
});

test('ftpRoots (Р-83): .gitignore и .gitattributes не в «Не выкладывать» — не корни; исключённое в PhpStorm — не корень, папка над ним дробится', () => {
  const { ftpRoots } = require('../plugins/kit/scripts/lib/prod-ftp');
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd(PARAMS), '.gitignore': 'x\n', '.gitattributes': '* text=auto\n', 'a.php': '1',
    'sub/.gitignore': 'y\n', 'gulpfile.js': '1', 'src/scss/s.scss': '1', 'src/js/app.js': '1', 'src/i.php': '1', 'lib/l.php': '1' });
  assert.deepEqual(ftpRoots(dir, kitInfo(dir)), ['a.php', 'gulpfile.js', 'lib/', 'src/'], 'служебные файлы git — не корни');
  writeFiles(dir, { '.idea/deployment.xml': DEPLOYMENT(['src/scss', 'gulpfile.js']) });
  assert.deepEqual(ftpRoots(dir, kitInfo(dir)), ['a.php', 'lib/', 'src/i.php', 'src/js/']);
  // Р-88: «Claude по SSH» — исключённое в PhpStorm — обычные файлы сайта и в корнях
  writeFiles(dir, { '.claude/CLAUDE.md': paramsMd({ ...PARAMS, 'Выкладка': 'Claude по SSH' }) });
  assert.deepEqual(ftpRoots(dir, kitInfo(dir)), ['a.php', 'gulpfile.js', 'lib/', 'src/']);
});

test('отметка: поля не того типа — пустые; BOM не мешает; записей сессий и функций для них нет (48.7)', () => {
  const dir = makeProject({});
  const file = path.join(dir, MARK_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ sessions: { ok: { at: new Date().toISOString(), result: 'need' } }, named: ['a', 3, null, 'b'], pending: 'нет' }));
  assert.deepEqual(readMark(dir), { named: ['a', 'b'], pending: [], answered: { absent: [], code: [], taken: [] } });
  for (const raw of ['[]', 'null', '5', '"s"', '{"sessions":[1],"named":{}}']) {
    fs.writeFileSync(file, raw);
    assert.deepEqual(readMark(dir), { named: [], pending: [], answered: { absent: [], code: [], taken: [] } }, raw);
  }
  fs.writeFileSync(file, String.fromCharCode(0xfeff) + JSON.stringify({ named: ['z.zip'] }));
  assert.deepEqual(readMark(dir), { named: ['z.zip'], pending: [], answered: { absent: [], code: [], taken: [] } }, 'BOM не мешает');
  for (const name of ['markSession', 'sessionDone', 'lastNeed']) assert.equal(prod[name], undefined, name);
  const src = fs.readFileSync(require.resolve('../plugins/kit/scripts/lib/prod'), 'utf8');
  assert.doesNotMatch(src, /sessions|MARK_TTL/, 'записей сессий в lib/prod.js нет');
});

test('правила без SSH — в lib/prod.js (48.6): имя пути, вотчеры и объём, папка конфликтов, blob и его варианты; lib/prod.js не берёт lib/prod-ssh.js', () => {
  for (const name of ['badName', 'watcherHits', 'bigOf', 'stopLines', 'conflictDir', 'md5Eol', 'catBlobs', 'blobHashes', 'blobVariants', 'readText', 'clean']) {
    assert.equal(typeof prod[name], 'function', name);
  }
  assert.equal(prod.UNKNOWN_SIZE, 1024 * 1024);
  assert.equal(prod.SKIP, 'Отложить');
  assert.ok(!fs.readFileSync(require.resolve('../plugins/kit/scripts/lib/prod'), 'utf8').includes("require('./prod-ssh')"), 'без круговой зависимости');
  assert.equal(md5Eol(Buffer.from('a\r\nb\n'), false), md5('a\nb\n'));
  assert.equal(md5Eol(Buffer.from('a\r\nb\n'), true), md5('a\r\nb\r\n'));
});

test('без SSH (48.8): summaryLine с ftp — в конце фраза, что удалённые на сервере файлы и новые вне перечисленных папок по FTP не видны; local — «лежит в рабочей копии»; stopLines — ответ по объёму с --ftp-done', () => {
  const NOTE = ' Удалённые на сервере файлы и новые вне перечисленных папок по FTP не видны.';
  assert.equal(summaryLine({ env: 'прод', ftp: true }), '[kit] Синхронизация с продом: прод совпадает с git.' + NOTE);
  assert.equal(summaryLine({ env: 'дев', changed: ['a.php'], skipped: [{ path: 'x.zip', why: 'архив' }], ftp: true }),
    '[kit] Синхронизация с девом: файлов без kit: изменено 1, добавлено 0, удалено 0. Не забрано, осталось на сервере: x.zip (архив).' + NOTE);
  assert.ok(!summaryLine({ env: 'прод', changed: ['a.php'] }).includes('FTP'), 'по SSH фразы нет');
  // Р-68: новое не забираемое лежит в рабочей копии — отдельной частью, между «не забрано» и «ждёт удаления»
  assert.equal(summaryLine({ env: 'прод', skipped: [{ path: 'a.zip', why: 'архив' }], local: [{ path: 'd.sql', why: 'архив' }], waiting: ['w.php'], ftp: true }),
    '[kit] Синхронизация с продом: файлов без kit: изменено 0, добавлено 0, удалено 0. Не забрано, осталось на сервере: a.zip (архив). ' +
    'Не забрано, лежит в рабочей копии, в git не идёт — удали сам, если не нужен: d.sql (архив). Ждёт удаления с сервера: w.php.' + NOTE);
  const big = bigOf([{ path: 'a.bin', size: 60 * 1024 * 1024 }], ENTRY_LIMIT);
  assert.equal(stopLines(null, big, ENTRY_LIMIT, '--ftp-done ').pop(), 'спроси пользователя одним AskUserQuestion: по объёму — Забрать всё ' +
    '(`prod-sync.js --ftp-done --big-ok`) / Не забирать папки (допиши их в .gitignore и повтори синхронизацию) / Отложить');
  for (const name of ['dirtyPaths', 'readWork', 'pendingEntry']) assert.equal(typeof prod[name], 'function', name);
  assert.deepEqual([...prod.REGULAR].sort(), ['100644', '100755']);
});

test('ftpRoots (48.8, Р-69): шаблон gitignore-bitrix с рабочими папками и «Не выкладывать: local/modules» — спуск: bitrix/ и upload/ целиком в корнях нет', () => {
  const { ftpRoots } = require('../plugins/kit/scripts/lib/prod-ftp');
  const tpl = fs.readFileSync(path.join(__dirname, '..', 'plugins', 'kit', 'skills', 'project-init', 'templates', 'gitignore-bitrix'), 'utf8');
  const dir = gitRepo({
    '.claude/CLAUDE.md': paramsMd({ ...PARAMS, 'Не выкладывать': '.gitignore, local/modules' }), '.gitignore': tpl + '\n' + WORK_GITIGNORE,
    'index.php': '1', 'bitrix/templates/theme/a.php': '1', 'bitrix/php_interface/init.php': '1', 'local/x.php': '1', 'local/templates/t/b.php': '1',
    'local/php_interface/init.php': '1', 'local/modules/m/inc.php': '1', 'upload/docs/d.txt': '1', 'docs/readme.md': '1', 'docs/superpowers/p.md': '1',
  });
  writeFiles(dir, { 'upload/forced/f.dat': '1' });
  git(dir, 'add', '-f', 'upload/forced/f.dat'); // добавлен через -f под целиком исключённой папкой — сам корень
  // bitrix/ дробится до рабочих папок (.gitignore с «!»), upload/ — до upload/docs/; local/ — без local/modules («Не выкладывать»);
  // docs/ — без docs/superpowers (служебное ALWAYS_SKIP)
  assert.deepEqual(ftpRoots(dir, kitInfo(dir)), ['bitrix/php_interface/init.php', 'bitrix/templates/theme/', 'docs/readme.md', 'index.php',
    'local/php_interface/', 'local/templates/', 'local/x.php', 'upload/docs/', 'upload/forced/f.dat']);
});

test('ftpRoots (Р-71): локальный игнорируемый local/php_interface/dbconn.php на диске — local/ целиком в корнях нет, его соседние части есть, dbconn.php ни в один корень не попадает', () => {
  const { ftpRoots } = require('../plugins/kit/scripts/lib/prod-ftp');
  const files = { '.claude/CLAUDE.md': paramsMd({ ...PARAMS, 'Не выкладывать': '.gitignore' }), '.gitignore': '/local/php_interface/dbconn.php\n/cache/\n*.log\n', 'index.php': '1',
    'local/x.php': '1', 'local/templates/t/a.php': '1', 'local/php_interface/init.php': '1', 'bitrix/templates/b.php': '1' };
  const dir = gitRepo(files);
  const before = ftpRoots(dir, kitInfo(dir));
  assert.deepEqual(before, ['bitrix/', 'index.php', 'local/'], 'без локального игнорируемого — каталоги целиком');
  // локальная настройка и прочее игнорируемое: в local/ — дробится; кеш в корне проекта и лог вне каталогов сайта корней не дробят
  writeFiles(dir, { 'local/php_interface/dbconn.php': '<?php $DBHost = "localhost";', 'cache/x/y.dat': 'c', 'app.log': 'l' });
  const roots = ftpRoots(dir, kitInfo(dir));
  assert.deepEqual(roots, ['bitrix/', 'index.php', 'local/php_interface/init.php', 'local/templates/', 'local/x.php']);
  const covered = (p) => roots.some((r) => p === r || (r.endsWith('/') && p.startsWith(r)));
  assert.ok(!covered('local/php_interface/dbconn.php'), 'dbconn.php ни в один корень не попадает');
  assert.ok(covered('local/php_interface/init.php') && covered('local/templates/t/a.php'), 'отслеживаемое — в корнях');
  // целиком игнорируемая папка внутри каталога сайта (одной записью «папка/») — тоже дробит
  writeFiles(dir, { 'bitrix/templates/node_modules/m/i.js': 'x', '.gitignore': '/local/php_interface/dbconn.php\n/cache/\n*.log\nnode_modules/\n' });
  assert.deepEqual(ftpRoots(dir, kitInfo(dir)), ['bitrix/templates/b.php', 'index.php', 'local/php_interface/init.php', 'local/templates/', 'local/x.php']);
});

test('ftpRoots (48.8): папки с «/», по алфавиту; .claude, «Не выкладывать», ссылки — нет; lib/prod-ftp.js не берёт prod-ssh и prod-sync', () => {
  const { ftpRoots } = require('../plugins/kit/scripts/lib/prod-ftp');
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd({ ...PARAMS, 'Не выкладывать': '.gitignore, /dist' }), '.gitignore': 'x\n', 'b.php': '1',
    'local/a/x.php': '1', 'local/y.php': '1', 'dist/app.js': '1', 'папка с пробелом/z.php': '1', 'sub/.gitignore': 'y\n', 'a.php': '1' });
  git(dir, 'update-index', '--add', '--cacheinfo', '120000,' + git(dir, 'hash-object', '-w', '--stdin').trim() + ',link');
  // sub/ — только sub/.gitignore («Не выкладывать» без «/» в начале — в любой папке), dist/ — «/dist», link — ссылка
  assert.deepEqual(ftpRoots(dir, kitInfo(dir)), ['a.php', 'b.php', 'local/', 'папка с пробелом/']);
  const src = fs.readFileSync(require.resolve('../plugins/kit/scripts/lib/prod-ftp'), 'utf8');
  assert.ok(!/require\('\.\/prod-ssh'\)|require\('\.\.\/prod-sync'\)/.test(src), 'без круговой зависимости и без SSH');
});

test('bigOf и stopLines (48.6): «Синхронизация остановлена, ничего не записано»; варианты «… / Отложить», флаги prod-sync.js', () => {
  const MB = 1024 * 1024;
  assert.equal(bigOf([{ path: 'a.bin', size: 10 * MB }, { path: 'b.php' }], ENTRY_LIMIT), null);
  const big = bigOf([{ path: 'media/a/b/c/1.bin', size: 40 * MB }, { path: '2.bin', size: 20 * MB }, { path: 'x.php' }], ENTRY_LIMIT);
  assert.deepEqual(big, { total: 61 * MB, top: [['media/a/b/', 40 * MB], ['2.bin', 20 * MB], ['x.php', MB]] }, 'размер неизвестен — 1 МБ');
  const ask = 'спроси пользователя одним AskUserQuestion: ';
  const byWatchers = 'по вотчерам — Забирать (`prod-sync.js --watchers-ok`; лучше выключить вотчеры на время синхронизации) / Отложить';
  const bySize = 'по объёму — Забрать всё (`prod-sync.js --big-ok`) / Не забирать папки (допиши их в .gitignore и повтори синхронизацию) / Отложить';
  assert.deepEqual(stopLines({ exts: ['scss'], hits: ['a.scss'] }, big, ENTRY_LIMIT), [
    'Синхронизация остановлена, ничего не записано:',
    '  File Watchers PhpStorm (scss) — среди забираемого 1 файл: a.scss; пересборка перезапишет результат, PhpStorm (Always) зальёт его на сервер',
    '  Забрать за одну синхронизацию — 61 МБ (больше 50 МБ); самые тяжёлые папки: media/a/b/ — 40 МБ, 2.bin — 20 МБ, x.php — 1 МБ',
    ask + byWatchers + '; ' + bySize + '; оба ответа «забирать» — флаги вместе',
  ]);
  assert.equal(stopLines(null, big, ENTRY_LIMIT).pop(), ask + bySize);
  assert.equal(stopLines({ exts: ['scss'], hits: ['a.scss'] }, null, ENTRY_LIMIT).pop(), ask + byWatchers);
  // 48.12а: флаги уже данных ответов — в обеих командах (иначе ответ по вотчерам или объёму снова спросил бы об удалённых и новом коде)
  assert.equal(stopLines({ exts: ['scss'], hits: ['a.scss'] }, big, ENTRY_LIMIT, '--delete-ok --new-ok ').pop(), ask +
    byWatchers.replace('--watchers-ok', '--delete-ok --new-ok --watchers-ok') + '; ' + bySize.replace('--big-ok', '--delete-ok --new-ok --big-ok') +
    '; оба ответа «забирать» — флаги вместе');
});
