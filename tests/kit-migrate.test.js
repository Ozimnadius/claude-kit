'use strict';
// Переезд на kit 4.0 (kit-migrate.js): пути, параметры, .gitignore и сам переезд во временных репозиториях git.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { gitRepo, git, writeFiles, runScript, PLUGIN } = require('./helpers');
const { paramsMd, journalFiles } = require('./fixtures');
const { mapPath, rewriteParams, rewriteGitignore } = require('../plugins/kit/scripts/kit-migrate');
const { kitInfo } = require('../plugins/kit/scripts/lib/project');
const { oldFormat } = require('../plugins/kit/scripts/lib/journal');

const VERSION = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8')).version;
const DENY = fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'templates', 'htaccess-deny'), 'utf8');
const ENV = {
  GIT_AUTHOR_NAME: 'kit', GIT_AUTHOR_EMAIL: 'kit@test.local',
  GIT_COMMITTER_NAME: 'kit', GIT_COMMITTER_EMAIL: 'kit@test.local',
};
const migrate = (dir, ...args) => runScript('kit-migrate.js', { args, cwd: dir, env: ENV });

// .gitignore проекта kit 3.x - копия шаблона gitignore-general до 4.0 (шаблон меняет 51.7, тест от него не зависит).
const OLD_GITIGNORE = [
  '# Служебное IDE и Claude Code: в git только правила, .htaccess, документы и скрипты `/kit:server`',
  '/.idea/', '/.claude/*', '!/.claude/CLAUDE.md', '!/.claude/.htaccess',
  '!/.claude/scripts/', '!/.claude/scripts/**', '!/.claude/docs/', '!/.claude/docs/**', '',
  '# Снимки /kit:visual - только локально (из-под админа)', '/.claude/docs/visual/', '',
  '# Секреты и зависимости', '.env', 'node_modules/', '',
].join('\n');

const OLD_PARAMS = {
  'Режим': 'общий',
  'Журнал': '.claude/docs/progress.md',
  'План выкладки': '.claude/docs/deploy-prod.md',
  'Не выкладывать': '.idea, .git, .claude',
  'Версия kit': '3.4.4',
};

// Проект kit 3.x: журнал по частям в .claude/docs, план, проектный скрипт /kit:server; всё закоммичено.
function oldProject(extra = {}, { gitignore = true } = {}) {
  return gitRepo({
    '.claude/CLAUDE.md': paramsMd(OLD_PARAMS),
    ...(gitignore ? { '.gitignore': OLD_GITIGNORE } : {}),
    ...journalFiles(undefined, '.claude/docs'),
    '.claude/docs/deploy-prod.md': '# План выкладки\n',
    '.claude/docs/work/plan.md': '# План\n- [ ] 1.2\n',
    '.claude/scripts/01-check.php': '<?php\necho 1;\n',
    'index.php': '<?php\n',
    ...extra,
  });
}

// Коммит переезда oldProject(): переименования, параметры, .gitignore, .kit/.htaccess.
const BASE_COMMIT = [
  'A\t.kit/.htaccess',
  'M\t.claude/CLAUDE.md',
  'M\t.gitignore',
  'R100\t.claude/docs/deploy-prod.md\t.kit/deploy-prod.md',
  'R100\t.claude/docs/journal/decisions.md\t.kit/journal/decisions.md',
  'R100\t.claude/docs/progress.md\t.kit/progress.md',
  'R100\t.claude/docs/work/plan.md\t.kit/work/plan.md',
  'R100\t.claude/scripts/01-check.php\t.kit/scripts/01-check.php',
].sort();

const read = (dir, rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
const exists = (dir, rel) => fs.existsSync(path.join(dir, rel));
const head = (dir) => git(dir, 'rev-parse', 'HEAD').trim();
const committed = (dir) => git(dir, 'diff-tree', '--no-commit-id', '--name-status', '-r', '-M', 'HEAD').trim().split('\n').sort();
const status = (dir) => git(dir, 'status', '--porcelain=v1', '-uall').split('\n').filter(Boolean).sort();

function files(dir, rel = '') {
  const out = {};
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const r = rel ? rel + '/' + e.name : e.name;
    if (r === '.git') continue;
    if (e.isDirectory()) Object.assign(out, files(dir, r));
    else out[r] = read(dir, r);
  }
  return out;
}
// Всё, что переезд мог бы тронуть: HEAD, индекс, git status и файлы рабочей копии с содержимым.
const snapshot = (dir) => ({
  head: head(dir), staged: git(dir, 'diff', '--cached', '--name-status'), status: status(dir), files: files(dir),
});

test('mapPath: .claude/docs/work/a.md → .kit/work/a.md, .claude/docs/visual/x.png → .kit/visual/x.png, .claude/scripts/01.php → .kit/scripts/01.php, .claude/kit-inbox.jsonl → .kit/inbox.jsonl, .claude/settings.json → null', () => {
  assert.equal(mapPath('.claude/docs/work/a.md'), '.kit/work/a.md');
  assert.equal(mapPath('.claude/docs/visual/x.png'), '.kit/visual/x.png');
  assert.equal(mapPath('.claude/scripts/01.php'), '.kit/scripts/01.php');
  assert.equal(mapPath('.claude/kit-inbox.jsonl'), '.kit/inbox.jsonl');
  assert.equal(mapPath('.claude/kit-prod.json'), '.kit/prod.json');
  assert.equal(mapPath('.claude/docs/progress.md'), '.kit/progress.md');
  assert.equal(mapPath('.claude\\docs\\journal\\bugs.md'), '.kit/journal/bugs.md', 'обратная косая - как прямая');
  assert.equal(mapPath('.claude/settings.json'), null);
  assert.equal(mapPath('.claude/CLAUDE.md'), null);
  assert.equal(mapPath('.claude/docs'), null);
  assert.equal(mapPath('docs/progress.md'), null);
});

test('rewriteParams: «Журнал», «План выкладки», «Не выкладывать» + .kit, «Версия kit»; прочие строки без изменений', () => {
  // Пути .claude/docs в тексте правил (вне раздела параметров) скрипт не трогает - это правка Claude с согласия пользователя.
  const rules = (md) => md.replace('- Тест.', '- Документы - в `.claude/docs/`, журнал .claude/docs/progress.md.');
  const src = rules(paramsMd({
    'Режим': 'общий', 'Журнал': '.claude/docs/progress.md', 'План выкладки': '`.claude/docs/deploy-prod.md`',
    'Не выкладывать': '.idea, .git, .claude', 'Не коммитить': '.superpowers, .claude/docs/visual', 'Версия kit': '3.4.4',
  }));
  const want = rules(paramsMd({
    'Режим': 'общий', 'Журнал': '.kit/progress.md', 'План выкладки': '`.kit/deploy-prod.md`',
    'Не выкладывать': '.idea, .git, .claude, .kit', 'Не коммитить': '.superpowers, .claude/docs/visual', 'Версия kit': '4.0.0',
  }));
  assert.equal(rewriteParams(src, '4.0.0'), want);
  assert.equal(rewriteParams(want, '4.0.0'), want, 'повтор ничего не меняет');
  assert.equal(rewriteParams(src.replace(/\n/g, '\r\n'), '4.0.0'), want.replace(/\n/g, '\r\n'), 'CRLF сохраняется');
  // «Версии kit» нет - дописывается последней строкой параметров; «Не выкладывать: —» - .kit.
  assert.equal(rewriteParams(paramsMd({ 'Режим': 'общий', 'Не выкладывать': '—' }), '4.0.0'),
    paramsMd({ 'Режим': 'общий', 'Не выкладывать': '.kit', 'Версия kit': '4.0.0' }));
});

test('rewriteGitignore: старые строки .claude/docs и .claude/scripts убраны, строки .kit дописаны один раз', () => {
  const out = rewriteGitignore(OLD_GITIGNORE);
  const lines = out.split('\n');
  assert.doesNotMatch(out, /\.claude\/(docs|scripts)/);
  assert.doesNotMatch(out, /Снимки/, 'комментарий, под которым не осталось строк, убран');
  for (const l of ['/.kit/visual/', '/.kit/inbox.jsonl', '/.kit/prod.json']) assert.equal(lines.filter((x) => x === l).length, 1, l);
  for (const l of ['/.idea/', '/.claude/*', '!/.claude/CLAUDE.md', '!/.claude/.htaccess', '.env', 'node_modules/']) assert.ok(lines.includes(l), l);
  assert.doesNotMatch(out, /\n\n\n/);
  assert.ok(out.endsWith('\n'));
  assert.equal(rewriteGitignore(out), out, 'повтор ничего не меняет');
  assert.equal(rewriteGitignore(OLD_GITIGNORE.replace(/\n/g, '\r\n')), out.replace(/\n/g, '\r\n'), 'CRLF сохраняется');
  const fresh = rewriteGitignore('').split('\n');
  assert.ok(fresh[0].startsWith('#'));
  assert.deepEqual(fresh.slice(1), ['/.kit/visual/', '/.kit/inbox.jsonl', '/.kit/prod.json', '']);
});

test('--check: код 1, список «откуда → куда», рабочая копия и индекс не изменились', () => {
  const dir = oldProject();
  writeFiles(dir, { '.claude/docs/work/spec.md': '# Спек\n', '.claude/docs/visual/home.png': 'снимок' });
  const snap = snapshot(dir);
  const r = migrate(dir, '--check');
  assert.equal(r.code, 1, r.stdout + r.stderr);
  for (const line of [
    '.claude/docs/progress.md → .kit/progress.md',
    '.claude/scripts/01-check.php → .kit/scripts/01-check.php',
    '.claude/docs/work/spec.md → .kit/work/spec.md',
    '.claude/docs/visual/home.png → .kit/visual/home.png',
  ]) assert.ok(r.stdout.includes(line), line + '\n' + r.stdout);
  assert.match(r.stdout, /не в git: \.kit\/work\/spec\.md/, 'что останется незакоммиченным');
  assert.match(r.stdout, /Журнал: \.claude\/docs\/progress\.md → \.kit\/progress\.md/);
  assert.match(r.stdout, /--go --id/);
  assert.deepEqual(snapshot(dir), snap);
  assert.ok(!exists(dir, '.kit'), '.kit/.htaccess при --check не создаётся');
});

test('--check: сотни файлов - строки свёрнуты по папкам', () => {
  const archive = {};
  for (let i = 0; i < 45; i++) archive[`.claude/docs/archive/plan-${i}.md`] = `# ${i}\n`;
  const dir = oldProject(archive);
  const r = migrate(dir, '--check');
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.ok(r.stdout.includes('.claude/docs/archive/ → .kit/archive/ (файлов: 45)'), r.stdout);
  assert.ok(r.stdout.includes('.claude/docs/progress.md → .kit/progress.md'), r.stdout);
  assert.ok(!r.stdout.includes('plan-7.md'), r.stdout);
});

test('--go: коммит - переименования, CLAUDE.md, .gitignore, .kit/.htaccess; oldFormat пуст', () => {
  const dir = oldProject();
  writeFiles(dir, { '.claude/docs/visual/home.png': 'снимок' });
  const before = head(dir);
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(committed(dir), BASE_COMMIT);
  assert.equal(git(dir, 'log', '-1', '--format=%B'), '51.6: переезд на kit 4.0 - документы kit в .kit/\n\n');
  assert.equal(git(dir, 'rev-parse', 'HEAD~1').trim(), before, 'один новый коммит');
  assert.ok(r.stdout.includes('коммит переезда ' + head(dir)), r.stdout);
  assert.ok(r.stdout.includes('коммит до переезда ' + before), r.stdout);
  assert.deepEqual(oldFormat(kitInfo(dir)), []);
  assert.deepEqual(status(dir), [], 'снимок в .kit/visual/ игнорируется');
  assert.equal(read(dir, '.kit/visual/home.png'), 'снимок');
  assert.ok(!exists(dir, '.claude/docs') && !exists(dir, '.claude/scripts'), 'пустые старые папки удалены');
  assert.equal(git(dir, 'show', 'HEAD:.kit/.htaccess'), DENY);
  const md = git(dir, 'show', 'HEAD:.claude/CLAUDE.md');
  assert.equal(md, paramsMd({ ...OLD_PARAMS, 'Журнал': '.kit/progress.md', 'План выкладки': '.kit/deploy-prod.md',
    'Не выкладывать': '.idea, .git, .claude, .kit', 'Версия kit': VERSION }));
  assert.equal(read(dir, '.claude/CLAUDE.md'), md);
  const gi = git(dir, 'show', 'HEAD:.gitignore');
  assert.equal(gi, rewriteGitignore(OLD_GITIGNORE));
  assert.equal(read(dir, '.gitignore'), gi);
});

test('--go с незакоммиченной работой: правка .claude/docs/work/plan.md, неотслеживаемый .claude/docs/work/spec.md, правка CLAUDE.md вне параметров - в коммите их нет, после коммита те же изменения по новым путям', () => {
  const dir = oldProject({ '.claude/docs/archive/old.md': '# старое\n' });
  const md0 = read(dir, '.claude/CLAUDE.md');
  writeFiles(dir, {
    '.claude/docs/work/plan.md': '# План\n- [ ] 1.2\n- [ ] 1.3 правка\n',
    '.claude/docs/work/spec.md': '# Спек\n',
    '.claude/CLAUDE.md': md0.replace('- Тест.', '- Тест.\n- Новое правило.'),
  });
  fs.rmSync(path.join(dir, '.claude/docs/archive/old.md'));
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(committed(dir), [...BASE_COMMIT, 'R100\t.claude/docs/archive/old.md\t.kit/archive/old.md'].sort());
  assert.deepEqual(status(dir), [' D .kit/archive/old.md', ' M .claude/CLAUDE.md', ' M .kit/work/plan.md', '?? .kit/work/spec.md']);
  assert.equal(git(dir, 'show', 'HEAD:.kit/work/plan.md'), '# План\n- [ ] 1.2\n', 'в коммите - содержимое из HEAD');
  assert.equal(read(dir, '.kit/work/plan.md'), '# План\n- [ ] 1.2\n- [ ] 1.3 правка\n', 'правка - в рабочей копии');
  assert.equal(read(dir, '.kit/work/spec.md'), '# Спек\n');
  const headMd = git(dir, 'show', 'HEAD:.claude/CLAUDE.md');
  assert.match(headMd, /^- Журнал: \.kit\/progress\.md$/m);
  assert.doesNotMatch(headMd, /Новое правило/);
  const workMd = read(dir, '.claude/CLAUDE.md');
  assert.match(workMd, /^- Журнал: \.kit\/progress\.md$/m);
  assert.match(workMd, /^- Новое правило\.$/m);
  assert.match(r.stdout, /изменён: \.kit\/work\/plan\.md/);
});

test('--go: рабочая копия с CRLF (core.autocrlf=true, в git - LF) - самопроверка проходит, CLAUDE.md и .gitignore без правок чистые', () => {
  const dir = oldProject();
  git(dir, 'config', 'core.autocrlf', 'true');
  for (const f of git(dir, 'ls-files').trim().split('\n')) fs.rmSync(path.join(dir, f));
  git(dir, '-c', 'core.autocrlf=true', 'checkout', '--', '.');
  assert.match(read(dir, '.claude/CLAUDE.md'), /\r\n/);
  writeFiles(dir, { '.claude/docs/work/plan.md': '# План\r\n- [ ] 1.2\r\n- [ ] 1.3\r\n' });
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(committed(dir), BASE_COMMIT);
  const st = git(dir, '-c', 'core.autocrlf=true', 'status', '--porcelain=v1', '-uall').split('\n').filter(Boolean);
  assert.deepEqual(st, [' M .kit/work/plan.md']);
  assert.doesNotMatch(git(dir, 'show', 'HEAD:.claude/CLAUDE.md'), /\r/, 'в git - LF, как было');
  assert.match(read(dir, '.claude/CLAUDE.md'), /^- Журнал: \.kit\/progress\.md\r$/m, 'в рабочей копии - CRLF, как было');
});

test('--go: входящие из .claude/kit-inbox.jsonl и .kit/inbox.jsonl склеены, старые первыми; .kit/.htaccess от хука PhpStorm - в коммите как A', () => {
  const dir = oldProject();
  writeFiles(dir, {
    '.claude/kit-inbox.jsonl': '{"n":1}\n{"n":2}\n',
    '.kit/inbox.jsonl': '{"n":3}\n',
    '.kit/.htaccess': 'Require all denied\n',
  });
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.equal(read(dir, '.kit/inbox.jsonl'), '{"n":1}\n{"n":2}\n{"n":3}\n');
  assert.ok(!exists(dir, '.claude/kit-inbox.jsonl'));
  assert.deepEqual(committed(dir), BASE_COMMIT);
  assert.equal(git(dir, 'show', 'HEAD:.kit/.htaccess'), 'Require all denied\n');
  assert.deepEqual(status(dir), [], 'входящие теперь игнорируются');
});

test('--go: нет .gitignore - создаётся с блоком kit и входит в коммит как A', () => {
  const dir = oldProject({}, { gitignore: false });
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(committed(dir), BASE_COMMIT.map((l) => (l === 'M\t.gitignore' ? 'A\t.gitignore' : l)).sort());
  const gi = read(dir, '.gitignore');
  for (const l of ['/.kit/visual/', '/.kit/inbox.jsonl', '/.kit/prod.json']) assert.ok(gi.split('\n').includes(l), l);
  assert.equal(git(dir, 'show', 'HEAD:.gitignore'), gi);
  assert.deepEqual(status(dir), []);
});

test('в индексе подготовленные изменения - код 2, ничего не тронуто', () => {
  const dir = oldProject();
  writeFiles(dir, { 'index.php': '<?php echo 1;\n' });
  git(dir, 'add', 'index.php');
  const snap = snapshot(dir);
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /подготовленные изменения \(index\.php\)/);
  assert.deepEqual(snapshot(dir), snap);
  assert.ok(!exists(dir, '.kit'));
});

test('есть и .claude/kit-prod.json, и .kit/prod.json - код 2, ничего не тронуто', () => {
  const dir = oldProject();
  writeFiles(dir, { '.claude/kit-prod.json': '{"a":1}\n', '.kit/prod.json': '{"a":2}\n' });
  const snap = snapshot(dir);
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /есть и \.claude\/kit-prod\.json, и \.kit\/prod\.json/);
  assert.deepEqual(snapshot(dir), snap);
});

test('перенос файла упал посреди --go - код 3, перенесённое возвращено на место, git не тронут', () => {
  const dir = oldProject();
  writeFiles(dir, { '.kit/work': 'файл на месте папки' }); // .claude/docs/work/plan.md переехать не сможет
  const snap = snapshot(dir);
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /перенос остановился на \.claude\/docs\/work\/plan\.md .*возвращено на место, git не тронут/);
  assert.match(r.stdout, /коммита нет; уже сделано: \.kit\/\.htaccess создан из шаблона/);
  assert.equal(head(dir), snap.head);
  assert.equal(git(dir, 'diff', '--cached', '--name-status'), '');
  const now = files(dir);
  assert.equal(now['.kit/.htaccess'], DENY, '.kit/.htaccess остаётся - он первым');
  delete now['.kit/.htaccess'];
  assert.deepEqual(now, snap.files, 'остальные файлы - на старых местах');
});

test('secret-scan --cached нашёл запрещённый путь - код 2, коммита нет, индекс оставлен как есть, в выводе - как вернуть', () => {
  const dir = gitRepo({
    '.claude/CLAUDE.md': paramsMd({ ...OLD_PARAMS, 'Не коммитить': '.kit/scripts' }),
    '.gitignore': OLD_GITIGNORE, ...journalFiles(undefined, '.claude/docs'), '.claude/scripts/01-check.php': '<?php\n',
  });
  const before = head(dir);
  const r = migrate(dir, '--go', '--id', '51.6');
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stdout, /\.kit\/scripts\/01-check\.php: запрещённый путь/);
  assert.match(r.stdout, /индекс оставлен как есть/);
  assert.match(r.stdout, /как вернуть всё как было:\n {2}- git reset -q/);
  assert.equal(head(dir), before);
  assert.match(git(dir, 'diff', '--cached', '--name-status', '-M'), /^R100\t\.claude\/scripts\/01-check\.php\t\.kit\/scripts\/01-check\.php$/m);
});

test('повторный запуск после переезда - код 0 «нечего переносить»', () => {
  const dir = oldProject();
  const first = migrate(dir, '--go', '--id', '51.6');
  assert.equal(first.code, 0, first.stdout + first.stderr);
  const snap = snapshot(dir);
  const check = migrate(dir, '--check');
  assert.equal(check.code, 0, check.stdout + check.stderr);
  assert.match(check.stdout, /нечего переносить/);
  const go = migrate(dir, '--go', '--id', '51.7');
  assert.equal(go.code, 0, go.stdout + go.stderr);
  assert.match(go.stdout, /нечего переносить/);
  assert.deepEqual(snapshot(dir), snap);
});

test('аргументы: --go без --id, без аргументов, --check вместе с --go - код 4, ничего не тронуто', () => {
  const dir = oldProject();
  const snap = snapshot(dir);
  const noId = migrate(dir, '--go');
  assert.equal(noId.code, 4, noId.stdout + noId.stderr);
  assert.match(noId.stdout, /--id/);
  assert.equal(migrate(dir).code, 4);
  assert.equal(migrate(dir, '--check', '--go', '--id', '51.6').code, 4);
  assert.equal(migrate(dir, '--go', '--id').code, 4);
  assert.deepEqual(snapshot(dir), snap);
});
