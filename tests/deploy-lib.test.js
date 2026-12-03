'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { gitRepo, git, writeFiles, makeProject } = require('./helpers');
const { paramsMd } = require('./fixtures');
const { kitInfo } = require('../plugins/kit/scripts/lib/project');
const { skipRules, commitOfStep, baseFromPlan, changes, sectionOf, docsRules, docsChanges } = require('../plugins/kit/scripts/lib/deploy');
const { entryDeploy } = require('../plugins/kit/scripts/lib/prod');
const { parseRules, matchRules } = require('../plugins/kit/scripts/lib/paths');

const plan = (title, rows) => ['# Выкладка', '', '## ' + title, '', '| Шаг | Дата | Файлы | Коммит | Проверка |', '|---|---|---|---|---|',
  ...rows.map(([step, commit]) => '| ' + step + ' | 2026-10-15 | a.php | ' + (commit ? '`' + commit + '`' : '') + ' | ок |'), '',
  '## Удалить с сервера', ''].join('\n');

test('sectionOf: таблица по окружению', () => {
  assert.equal(sectionOf('прод'), 'Залито на прод');
  assert.equal(sectionOf('дев'), 'Залито на дев');
});

test('commitOfStep: точный ID до «: » — 32.1 не находит 32.10', () => {
  const dir = gitRepo({ 'a.php': '1' });
  writeFiles(dir, { 'a.php': '2' });
  git(dir, 'commit', '-q', '-am', '32.10: десятый');
  assert.equal(commitOfStep(dir, '32.1'), null);
  assert.ok(git(dir, 'rev-parse', 'HEAD').trim().startsWith(commitOfStep(dir, '32.10')));
  assert.equal(commitOfStep(dir, ''), null);
});

test('baseFromPlan: хеш из «Коммит»; пустой — по ID только с byStep; таблица по окружению', () => {
  const dir = gitRepo({ 'a.php': '1' });
  const first = git(dir, 'rev-parse', '--short', 'HEAD').trim();
  writeFiles(dir, { 'a.php': '2' });
  git(dir, 'commit', '-q', '-am', '1.2: правка');
  const step = git(dir, 'rev-parse', '--short', 'HEAD').trim();
  const file = path.join(dir, 'plan.md');
  fs.writeFileSync(file, plan('Залито на прод', [['1.1', first], ['1.2', '']]));
  assert.equal(baseFromPlan(file, 'прод'), first, 'без byStep пустая строка пропускается');
  assert.equal(baseFromPlan(file, 'прод', { cwd: dir, byStep: true }), step);
  assert.equal(baseFromPlan(file, 'дев', { cwd: dir, byStep: true }), null, 'таблицы «Залито на дев» нет');
  fs.writeFileSync(file, plan('Залито на дев', [['1.1', first]]));
  assert.equal(baseFromPlan(file, 'дев'), first);
  assert.equal(baseFromPlan(path.join(dir, 'нет.md'), 'прод'), null);
});

test('changes: незакоммиченное, удалённое и новые файлы; игнорируемое и исключённое — нет', () => {
  const dir = gitRepo({ '.gitignore': 'ign/\n', 'a.php': '1', 'b.php': '1', '.claude/CLAUDE.md': paramsMd({ 'Выкладка': 'Claude по SSH' }) });
  const base = git(dir, 'rev-parse', 'HEAD').trim();
  writeFiles(dir, { 'a.php': '2', 'new/с пробелом.php': 'n', 'ign/x.php': 'i', '.claude/docs/x.md': 'd', '.idea/w.xml': 'x',
    '.kit/work/x.md': 'd', '.kit/scripts/01-x.php': '<?php',
    '.superpowers/brainstorm/a.html': 's', '.worktrees/w/a.php': 'w', 'docs/superpowers/specs/s.md': 'p' });
  fs.unlinkSync(path.join(dir, 'b.php'));
  const rules = skipRules(kitInfo(dir));
  const wt = changes(dir, base, rules);
  assert.deepEqual(wt.upload.map((i) => i.path).sort(), ['a.php', 'new/с пробелом.php']);
  assert.deepEqual(wt.del.map((i) => i.path), ['b.php']);
});

const commitAll = (dir, msg) => {
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', msg);
};
const sorted = (items) => items.map((i) => i.path).sort();
const items = (list) => list.map((i) => i.status + ' ' + i.path).sort();

test('changes с exclude: файл только из коммита синхронизации после базы — не в списке; тот же файл, изменённый потом шагом, — в списке', () => {
  const dir = gitRepo({ 'a.php': '1', 'b.php': '1', 'c.php': '1', 'd.php': '1', 'e.php': '1', 'f.php': '1', 'old.php': 'o' });
  const base = git(dir, 'rev-parse', 'HEAD').trim();
  writeFiles(dir, { 'a.php': 'шаг' });
  commitAll(dir, '1.1: шаг до синхронизации');
  // синхронизация с продом: изменённый, удалённый, новый и переименованный на сервере
  writeFiles(dir, { 'b.php': 'сервер', 'd.php': 'сервер', 'e.php': 'сервер', 'n/новый файл.php': 'сервер', 'new.php': 'o' });
  fs.unlinkSync(path.join(dir, 'c.php'));
  fs.unlinkSync(path.join(dir, 'old.php'));
  commitAll(dir, 'Прод: изменения без kit на 2026-10-30 (6 файлов)');
  writeFiles(dir, { 'd.php': 'шаг после' });
  commitAll(dir, '1.2: шаг после синхронизации');
  writeFiles(dir, { 'f.php': 'дев' });
  commitAll(dir, 'Дев: изменения без kit на 2026-10-30 (1 файл)');
  writeFiles(dir, { 'e.php': 'правка в рабочей копии' });

  const ed = entryDeploy(dir, base, 'прод');
  assert.deepEqual([...ed.exclude].sort(), ['b.php', 'c.php', 'n/новый файл.php', 'new.php', 'old.php']);
  assert.deepEqual(items(ed.include), ['M d.php', 'M e.php'], 'отличается от версии синхронизации — заливается');
  const all = changes(dir, base, []);
  assert.deepEqual(sorted(all.upload), ['a.php', 'b.php', 'd.php', 'e.php', 'f.php', 'n/новый файл.php', 'new.php']);
  assert.deepEqual(sorted(all.del), ['c.php', 'old.php']);
  const ch = changes(dir, base, [], ed.exclude, ed.include);
  assert.deepEqual(sorted(ch.upload), ['a.php', 'd.php', 'e.php', 'f.php'], 'шаги, правка рабочей копии и синхронизация с девом — в списке');
  assert.deepEqual(ch.del, []);
  assert.deepEqual(sorted(ch.excluded), ['b.php', 'c.php', 'n/новый файл.php', 'new.php', 'old.php']);
  const dev = entryDeploy(dir, base, 'дев');
  assert.deepEqual([...dev.exclude], ['f.php'], 'окружение — своё');
  assert.deepEqual(dev.include, []);
  // файл синхронизации удалён в рабочей копии или изменён в индексе — это наша правка
  fs.unlinkSync(path.join(dir, 'b.php'));
  writeFiles(dir, { 'new.php': 'o2' });
  git(dir, 'add', 'new.php');
  const after = entryDeploy(dir, base, 'прод');
  assert.deepEqual([...after.exclude].sort(), ['c.php', 'n/новый файл.php', 'old.php']);
  assert.deepEqual(items(after.include), ['D b.php', 'M d.php', 'M e.php', 'M new.php']);
  // удалённый синхронизацией файл снова лежит на диске (неотслеживаемый) — на сервере его нет
  writeFiles(dir, { 'c.php': 'снова' });
  const back = entryDeploy(dir, base, 'прод');
  assert.deepEqual([...back.exclude].sort(), ['n/новый файл.php', 'old.php']);
  assert.ok(items(back.include).includes('M c.php'));
});

test('entryDeploy: шаг вернул файл синхронизации к версии базы — залить; удалил добавленный синхронизацией — удалить с сервера', () => {
  const dir = gitRepo({ 'x.php': 'v1', 'keep.php': 'k' });
  const base = git(dir, 'rev-parse', 'HEAD').trim();
  writeFiles(dir, { 'x.php': 'v2 с сервера', 'n.php': 'с сервера', 'ign/s.log': 'с сервера' });
  commitAll(dir, 'Прод: изменения без kit на 2026-10-30 (3 файла)');
  // шаг отверг правку сервера: x.php — снова v1, n.php удалён; ign/ теперь под .gitignore, файл лежит на диске
  writeFiles(dir, { 'x.php': 'v1', '.gitignore': 'ign/\n' });
  fs.unlinkSync(path.join(dir, 'n.php'));
  git(dir, 'rm', '-q', '--cached', 'ign/s.log');
  commitAll(dir, '1.1: вернуть x.php, убрать n.php');
  const all = changes(dir, base, []);
  assert.deepEqual(sorted(all.upload), ['.gitignore'], 'от базы разницы нет — прежняя дыра');
  assert.deepEqual(all.del, []);
  const ed = entryDeploy(dir, base, 'прод');
  assert.deepEqual(items(ed.include), ['D n.php', 'M x.php']);
  assert.deepEqual([...ed.exclude], [], 'игнорируемый файл на диске — ни в одном списке');
  const ch = changes(dir, base, [], ed.exclude, ed.include);
  assert.deepEqual(sorted(ch.upload), ['.gitignore', 'x.php']);
  assert.deepEqual(sorted(ch.del), ['n.php']);
  assert.deepEqual(ch.excluded, []);
  // правило исключений действует и на добавленные пути
  assert.deepEqual(sorted(changes(dir, base, parseRules(['x.php', 'n.php']), ed.exclude, ed.include).upload), ['.gitignore']);
  // синхронизация другого окружения — не в счёт
  assert.deepEqual(entryDeploy(dir, base, 'дев'), { exclude: new Set(), include: [] });
});

test('entryDeploy: сравнение по содержимому, как у git diff — CRLF в рабочей копии при LF в git (core.autocrlf) — та же версия', () => {
  const dir = gitRepo({ 'x.php': 'v1\n' });
  const base = git(dir, 'rev-parse', 'HEAD').trim();
  writeFiles(dir, { 'x.php': 'v2\n', 'y.php': 'y\n' });
  commitAll(dir, 'Прод: изменения без kit на 2026-10-30 (2 файла)');
  git(dir, 'config', 'core.autocrlf', 'true');
  writeFiles(dir, { 'x.php': 'v2\r\n', 'y.php': 'другое\r\n' });
  const ed = entryDeploy(dir, base, 'прод');
  assert.deepEqual([...ed.exclude], ['x.php']);
  assert.deepEqual(items(ed.include), ['M y.php']);
});

test('entryDeploy и слияние: путь из коммита синхронизации ветки — исключается; изменённый самим слиянием — нет; база — HEAD — пусто', () => {
  const dir = gitRepo({ 'a.php': '1', 'g.php': '1', 'h.php': '1' });
  const base = git(dir, 'rev-parse', 'HEAD').trim();
  const main = git(dir, 'rev-parse', '--abbrev-ref', 'HEAD').trim();
  git(dir, 'checkout', '-q', '-b', 'side');
  writeFiles(dir, { 'g.php': 'сервер', 'h.php': 'сервер' });
  commitAll(dir, 'Прод: изменения без kit на 2026-10-30 (2 файла)');
  git(dir, 'checkout', '-q', main);
  writeFiles(dir, { 'a.php': 'шаг' });
  commitAll(dir, '1.1: шаг');
  git(dir, 'merge', '-q', '--no-ff', '--no-commit', 'side');
  writeFiles(dir, { 'g.php': 'правка при слиянии' });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'слияние');
  const ed = entryDeploy(dir, base, 'прод');
  assert.deepEqual([...ed.exclude], ['h.php']);
  assert.deepEqual(items(ed.include), ['M g.php']);
  assert.deepEqual(entryDeploy(dir, git(dir, 'rev-parse', 'HEAD').trim(), 'прод'), { exclude: new Set(), include: [] });
});

// Документы на сервер (с 4.0.0 - .kit): параметры проекта «Документы на сервере: да» по SSH.
const docsMd = (extra = {}) => paramsMd({ 'Выкладка': 'Claude по SSH', 'Окружение': 'прод', 'SSH прод': 'ok:/srv/site', 'Документы на сервере': 'да',
  'Не выкладывать': '.idea, .git, .claude, .kit', ...extra });
const DENY = 'Require all denied\n';

test('skipRules: .kit пропускается всегда - и без записи в «Не выкладывать»; только папка в корне (с 4.0.0)', () => {
  const rules = skipRules(kitInfo(makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Выкладка': 'Claude по SSH', 'Не выкладывать': '.idea' }) })));
  for (const p of ['.kit/work/a.md', '.kit/progress.md', '.kit/.htaccess', '.kit/scripts/01-x.php', '.KIT/Work/a.md']) assert.ok(matchRules(p, rules), p);
  for (const p of ['a.php', '.kitchen/a.php', 'local/.kit/a.php']) assert.ok(!matchRules(p, rules), p);
});

test('docsRules: записи .claude и .kit в «Не выкладывать» документам не мешают, прочие записи действуют (с 4.0.0)', () => {
  const info = kitInfo(makeProject({ '.claude/CLAUDE.md': docsMd({ 'Не выкладывать': '.idea, .git, /.claude/, .kit, /.kit/, .kit/work/secret.md' }) }));
  const rules = docsRules(info);
  for (const p of ['.kit/work/a.md', '.kit/progress.md', '.claude/CLAUDE.md', '.claude/.htaccess']) assert.ok(!matchRules(p, rules), p);
  assert.ok(matchRules('.kit/work/secret.md', rules), 'поимённая запись внутри .kit действует');
  assert.ok(matchRules('.idea/w.xml', rules));
});

test('docsChanges all: .claude/.htaccess и .kit/.htaccess первыми, затем документы .kit и .claude/CLAUDE.md, без scripts, visual, inbox.jsonl, prod.json; удалений нет', () => {
  const dir = gitRepo({
    '.claude/CLAUDE.md': docsMd(), '.claude/.htaccess': DENY, '.kit/.htaccess': DENY,
    '.kit/progress.md': 'журнал', '.kit/work/plan.md': 'план', '.kit/work/old.md': 'удалён', '.kit/scripts/01-x.php': '<?php',
    '.claude/settings.json': '{}', 'a.php': '1',
  });
  writeFiles(dir, { '.kit/work/new.md': 'новый', '.kit/visual/before/home.png': 'снимок', '.kit/inbox.jsonl': '{}', '.kit/prod.json': '{}',
    '.kit/scripts/visual/pages.json': '{}', '.claude/skills/x/SKILL.md': 's', '.claude/settings.local.json': '{}' });
  fs.unlinkSync(path.join(dir, '.kit', 'work', 'old.md'));
  const r = docsChanges(dir, kitInfo(dir), { all: true });
  assert.deepEqual(r.upload.slice(0, 2).map((i) => i.path), ['.claude/.htaccess', '.kit/.htaccess']);
  assert.deepEqual(sorted(r.upload.slice(2)), ['.claude/CLAUDE.md', '.kit/progress.md', '.kit/work/new.md', '.kit/work/plan.md']);
  assert.deepEqual(r.del, []);
  // какие .htaccess есть на диске - те и первыми
  fs.unlinkSync(path.join(dir, '.claude', '.htaccess'));
  const one = docsChanges(dir, kitInfo(dir), { all: true });
  assert.equal(one.upload[0].path, '.kit/.htaccess');
  assert.ok(!one.upload.some((i) => i.path === '.claude/.htaccess'));
});

test('docsChanges base: после переименования .claude/docs/a.md → .kit/a.md - .kit/a.md в upload, .claude/docs/a.md в del (переезд на kit 4.0)', () => {
  const dir = gitRepo({
    '.claude/CLAUDE.md': docsMd(), '.claude/.htaccess': DENY,
    '.claude/docs/progress.md': 'журнал', '.claude/docs/deploy-prod.md': 'план выкладки', '.claude/docs/work/plan.md': 'план',
    'a.php': '1',
  });
  const base = git(dir, 'rev-parse', 'HEAD').trim();
  // переезд, как kit-migrate.js: git mv по одному, .kit/.htaccess - новый файл, один коммит
  fs.mkdirSync(path.join(dir, '.kit', 'work'), { recursive: true });
  for (const [from, to] of [['.claude/docs/progress.md', '.kit/progress.md'], ['.claude/docs/deploy-prod.md', '.kit/deploy-prod.md'],
    ['.claude/docs/work/plan.md', '.kit/work/plan.md']]) git(dir, 'mv', from, to);
  writeFiles(dir, { '.kit/.htaccess': DENY });
  commitAll(dir, '51.10: переезд на kit 4.0');
  assert.match(git(dir, 'diff', '--name-status', '-M', base, 'HEAD'), /^R\d+\t\.claude\/docs\/work\/plan\.md\t\.kit\/work\/plan\.md$/m,
    'git видит переименование');
  const r = docsChanges(dir, kitInfo(dir), { base });
  assert.deepEqual(r.upload.map((i) => i.path), ['.claude/.htaccess', '.kit/.htaccess', '.kit/deploy-prod.md', '.kit/progress.md', '.kit/work/plan.md']);
  assert.deepEqual(items(r.del), ['D .claude/docs/deploy-prod.md', 'D .claude/docs/progress.md', 'D .claude/docs/work/plan.md']);
});

test('docsChanges base: удаления вне документов - сайт, .claude вне docs, снимки, .kit/scripts, любые .htaccess, похожие пути - не в del', () => {
  const dir = gitRepo({
    '.claude/CLAUDE.md': docsMd(), '.claude/.htaccess': DENY, '.kit/.htaccess': DENY,
    '.claude/docs/a.md': 'старая копия', '.claude/docs/visual/before/home.png': 'снимок в git', '.claude/docs/.htaccess': DENY,
    '.claude/scripts/01-x.php': '<?php', '.claude/settings.json': '{}', '.claude/skills/x/SKILL.md': 's', '.claude/kit-inbox.jsonl': '',
    '.claude/docsx/a.md': 'не документы', '.kit/work/b.md': 'документ', '.kit/scripts/01-y.php': '<?php', '.kit/scripts/visual/pages.json': '{}',
    'b.php': 'сайт', 'docs/a.md': 'сайт', 'local/.claude/docs/c.md': 'сайт', 'local/.kit/d.md': 'сайт',
  });
  const base = git(dir, 'rev-parse', 'HEAD').trim();
  const gone = ['.claude/.htaccess', '.kit/.htaccess', '.claude/docs/a.md', '.claude/docs/visual/before/home.png', '.claude/docs/.htaccess',
    '.claude/scripts/01-x.php', '.claude/settings.json', '.claude/skills/x/SKILL.md', '.claude/kit-inbox.jsonl', '.claude/docsx/a.md',
    '.kit/work/b.md', '.kit/scripts/01-y.php', '.kit/scripts/visual/pages.json', 'b.php', 'docs/a.md', 'local/.claude/docs/c.md', 'local/.kit/d.md'];
  for (const p of gone) fs.unlinkSync(path.join(dir, p));
  const r = docsChanges(dir, kitInfo(dir), { base });
  assert.deepEqual(items(r.del), ['D .claude/docs/a.md', 'D .kit/work/b.md'], 'только старая копия документа и удалённый документ .kit');
  assert.deepEqual(r.upload, [], '.htaccess нет на диске - заливать нечего');
  // то же в коммите
  commitAll(dir, '1.1: удаления');
  assert.deepEqual(items(docsChanges(dir, kitInfo(dir), { base }).del), ['D .claude/docs/a.md', 'D .kit/work/b.md']);
});
