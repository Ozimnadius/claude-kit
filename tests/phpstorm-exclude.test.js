'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { PLUGIN, makeProject, writeFiles, runScript } = require('./helpers');
const { paramsMd, progressMd } = require('./fixtures');
const { BETA, GAMMA, NO_BLOCK, BROKEN } = require('./deployment-fixtures');
const { readDeployment, isExcluded } = require('../plugins/kit/scripts/lib/deployment');
const { plainPath, mainRoot } = require('../plugins/kit/scripts/phpstorm-exclude');

const XML = '.idea/deployment.xml';
const hook = (dir) => runScript('phpstorm-exclude.js', { args: ['--hook'], input: { hook_event_name: 'SessionStart', source: 'startup', cwd: dir } });
const cli = (dir, ...args) => runScript('phpstorm-exclude.js', { args, cwd: dir });
const xmlOf = (dir) => fs.readFileSync(path.join(dir, XML), 'utf8');
const excluded = (dir) => readDeployment(xmlOf(dir)).servers[0].excluded;
// Хук отвечает JSON с systemMessage (его видит пользователь и Claude) — или ничего.
const msg = (r) => (r.stdout ? JSON.parse(r.stdout).systemMessage : '');
// Служебные папки superpowers исключаются всегда.
const TOOLS = ['.superpowers', '.worktrees', 'docs/superpowers'];

test('hooks.json: SessionStart запускает phpstorm-exclude.js --hook рядом с session-start.js', () => {
  const hooks = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'hooks', 'hooks.json'), 'utf8')).hooks.SessionStart[0];
  // fork — ответвлённая сессия (/fork, start_session с context: fork), с 47.8б.
  assert.equal(hooks.matcher, 'startup|resume|clear|compact|fork');
  const args = hooks.hooks.map((h) => h.args.join(' '));
  assert.deepEqual(args, ['${CLAUDE_PLUGIN_ROOT}/scripts/phpstorm-exclude.js --hook', '${CLAUDE_PLUGIN_ROOT}/scripts/session-start.js', '${CLAUDE_PLUGIN_ROOT}/scripts/remote-check.js']);
});

test('--hook: kit-exec.php (файл-канал /kit:server) не исключается из выкладки — иначе PhpStorm не залил бы его на сервер', () => {
  const dir = makeProject({ '.kit/progress.md': progressMd(), [XML]: BETA });
  const r = hook(dir);
  assert.equal(r.code, 0);
  assert.ok(!xmlOf(dir).includes('kit-exec'));
});

test('--hook: вне kit-проекта и без настроек выкладки — тишина, файл не тронут', () => {
  const foreign = makeProject({ [XML]: NO_BLOCK, 'index.php': '' });
  const r = hook(foreign);
  assert.equal(r.code, 0);
  assert.equal(r.stdout, '');
  assert.equal(xmlOf(foreign), NO_BLOCK);
  const noIdea = hook(makeProject({ '.kit/progress.md': progressMd() }));
  assert.equal(noIdea.stdout, '');
  const noComponent = makeProject({ '.kit/progress.md': progressMd(), [XML]: '<project version="4" />\n' });
  assert.equal(hook(noComponent).stdout, '');
});

test('--hook (beta) — дописаны .claude, .kit и служебные папки superpowers, systemMessage с сервером и подсказкой; повтор — тишина', () => {
  const dir = makeProject({ '.kit/progress.md': progressMd(), [XML]: BETA });
  const r = hook(dir);
  assert.equal(r.code, 0);
  const line = '[kit] Исключения PhpStorm: добавлено «ftp» — .claude, .kit, .superpowers, .worktrees, docs/superpowers. Если PhpStorm открыт и не подхватил — File → Reload All from Disk.';
  assert.deepEqual(JSON.parse(r.stdout), {
    systemMessage: line,
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: line },
  }, 'пользователю — systemMessage, Claude — additionalContext');
  assert.deepEqual(excluded(dir).slice(-5), ['.claude', '.kit', ...TOOLS]);
  assert.equal(hook(dir).stdout, '', 'второй запуск — добавлять нечего');
  assert.deepEqual(fs.readdirSync(path.join(dir, '.idea')), ['deployment.xml'], 'временный файл не остался');
});

test('--hook: папка документов внутри .kit не добавляется; «Не выкладывать» — только простые пути', () => {
  const md = paramsMd({ 'Журнал': '.kit/progress.md', 'Не выкладывать': '.idea, .git, .claude, .kit, ./local/modules, /bitrix/, *.back*, upload/ (кроме upload/docs/), C:\\x, ../y, ./.claude, ./.kit/work' });
  const dir = makeProject({ '.claude/CLAUDE.md': md, '.kit/progress.md': progressMd(), [XML]: NO_BLOCK });
  const r = hook(dir);
  assert.match(msg(r), /добавлено «ftp» — \.idea, \.git, \.claude, \.kit, local\/modules, bitrix, \.superpowers, \.worktrees, docs\/superpowers\./);
  assert.deepEqual(excluded(dir), ['.idea', '.git', '.claude', '.kit', 'local/modules', 'bitrix', ...TOOLS]);
});

test('--hook: неразобранный файл — systemMessage-предупреждение, файл не тронут, код 0', () => {
  const dir = makeProject({ '.kit/progress.md': progressMd(), [XML]: BROKEN });
  const r = hook(dir);
  assert.equal(r.code, 0);
  assert.match(msg(r), /^\[kit\] Исключения PhpStorm: \.idea\/deployment\.xml не разобран \(нет <\/paths> у сервера «ftp»\)/);
  assert.match(msg(r), /добавьте \.idea, \.git, \.claude, \.kit в Excluded Paths руками/);
  assert.equal(xmlOf(dir), BROKEN);
});

test('запись не удалась (файл только для чтения) — предупреждение с путями, временного файла нет; без --hook — код 2', {
  skip: process.platform !== 'win32' && 'на POSIX rename поверх файла только для чтения проходит — сбой записи так не смоделировать',
}, () => {
  const dir = makeProject({ '.kit/progress.md': progressMd(), [XML]: NO_BLOCK });
  const file = path.join(dir, XML);
  fs.chmodSync(file, 0o444);
  try {
    const r = hook(dir);
    assert.equal(r.code, 0);
    assert.match(msg(r), /^\[kit\] Исключения PhpStorm: не удалось записать \.idea\/deployment\.xml \(E[A-Z]+\) — добавьте в Excluded Paths руками: «ftp» — \.idea, \.git, \.claude, \.kit, \.superpowers, \.worktrees, docs\/superpowers\.$/);
    assert.equal(xmlOf(dir), NO_BLOCK);
    assert.deepEqual(fs.readdirSync(path.join(dir, '.idea')), ['deployment.xml'], 'временный файл удалён');
    const c = cli(dir);
    assert.equal(c.code, 2);
    assert.match(c.stdout, /не удалось записать/);
    assert.deepEqual(fs.readdirSync(path.join(dir, '.idea')), ['deployment.xml']);
  } finally {
    fs.chmodSync(file, 0o666);
  }
});

test('--hook в git worktree (.claude/worktrees/<имя>) — исключения основной папки по её параметрам', () => {
  const main = makeProject({ '.kit/progress.md': progressMd(), [XML]: NO_BLOCK });
  const wt = writeFiles(path.join(main, '.claude', 'worktrees', 'brave-turing-1a2b3c'), { '.kit/progress.md': progressMd(), 'index.php': '' });
  const r = hook(wt);
  assert.match(msg(r), /добавлено «ftp» — \.idea, \.git, \.claude, \.kit, \.superpowers, \.worktrees, docs\/superpowers\./);
  assert.deepEqual(excluded(main), ['.idea', '.git', '.claude', '.kit', ...TOOLS]);
  assert.equal(fs.existsSync(path.join(wt, '.idea')), false, 'в worktree .idea не создаётся');
  assert.equal(mainRoot('C:\\p\\site\\.claude\\worktrees\\x\\sub'), 'C:\\p\\site');
  assert.equal(mainRoot('/home/u/site/.claude/worktrees/x'), '/home/u/site');
  assert.equal(mainRoot('C:\\p\\site'), 'C:\\p\\site');
});

// «Документы на сервере: да» (zeta): на сервер уезжают .kit (без scripts, visual, inbox.jsonl, prod.json, db),
// .claude/CLAUDE.md и .claude/.htaccess (с 4.0.0).
const DENY = fs.readFileSync(path.join(PLUGIN, 'skills', 'project-init', 'templates', 'htaccess-deny'), 'utf8');
const OWN_DENY = 'Require all denied\n';
const docsProject = (extra = {}) => ({
  '.claude/CLAUDE.md': paramsMd({ 'Документы на сервере': 'да', ...extra }),
  '.claude/.htaccess': OWN_DENY,
  '.kit/.htaccess': OWN_DENY,
  '.kit/progress.md': progressMd(),
  '.kit/work/plan.md': 'план',
  '.kit/scripts/01-x.php': '<?php\n',
  '.claude/agents/x.md': '',
  '.claude/settings.local.json': '{}',
});
// .claude/settings.json — заранее с 47.8б: его пишет установка плагина на проект посреди /kit:project-init.
// Служебное .kit (KIT_LOCAL) исключается всегда, даже если файлов ещё нет.
const OPENED = ['.claude/agents', '.claude/settings.local.json', '.claude/worktrees', '.claude/settings.json', '.claude/skills', '.kit/scripts', '.kit/visual', '.kit/inbox.jsonl', '.kit/prod.json', '.kit/db'];
// gamma, где исключены и .claude, и .kit.
const GAMMA_KIT = GAMMA.replace('$PROJECT_DIR$/.claude" />\n', '$PROJECT_DIR$/.claude" />\n            <excludedPath local="true" path="$PROJECT_DIR$/.kit" />\n');
const OPEN_NOTE = 'На сервер уезжают .kit (без scripts, visual, inbox.jsonl, prod.json, db), .claude/CLAUDE.md и .claude/.htaccess (параметр «Документы на сервере: да») - '
  + 'после заливки проверьте снаружи, что /.kit/ и /.claude/ закрыты (check-closed).';

test('--hook, «Документы на сервере: да»: .claude и .kit убраны, исключены прочее в .claude, служебное .kit, worktrees и скиллы; повтор - тишина', () => {
  assert.ok(GAMMA_KIT.includes('$PROJECT_DIR$/.kit"'));
  const dir = makeProject({ ...docsProject(), [XML]: GAMMA_KIT });
  const r = hook(dir);
  assert.equal(r.code, 0);
  assert.equal(msg(r), '[kit] Исключения PhpStorm: убрано «ftp» — .claude, .kit; добавлено «ftp» — ' + [...OPENED, ...TOOLS].join(', ') + '. '
    + OPEN_NOTE + ' Если PhpStorm открыт и не подхватил — File → Reload All from Disk.');
  const ex = excluded(dir);
  assert.deepEqual(ex, ['.idea', '.git', '.gitignore', 'local/modules', ...OPENED, ...TOOLS]);
  for (const p of ['.claude/CLAUDE.md', '.claude/.htaccess', '.kit/.htaccess', '.kit/progress.md', '.kit/work/plan.md']) assert.equal(isExcluded(ex, p), false, p);
  for (const p of ['.kit/scripts/01-x.php', '.kit/visual/before/a.png', '.kit/inbox.jsonl', '.kit/prod.json', '.claude/agents/x.md']) assert.equal(isExcluded(ex, p), true, p);
  assert.equal(fs.readFileSync(path.join(dir, '.claude/.htaccess'), 'utf8'), OWN_DENY, 'свой .htaccess не перезаписан');
  assert.equal(fs.readFileSync(path.join(dir, '.kit/.htaccess'), 'utf8'), OWN_DENY, 'свой .kit/.htaccess не перезаписан');
  assert.equal(hook(dir).stdout, '', 'второй запуск — менять нечего');
  assert.equal(cli(dir, '--check').code, 0);
});

test('«Документы на сервере: да»: старая папка .claude/docs не уезжает - исключается как прочее содержимое .claude', () => {
  const dir = makeProject({ ...docsProject(), '.claude/docs/progress.md': progressMd(), [XML]: GAMMA });
  hook(dir);
  const ex = excluded(dir);
  assert.equal(isExcluded(ex, '.claude/docs/progress.md'), true);
  assert.equal(isExcluded(ex, '.kit/progress.md'), false);
});

test('«Документы на сервере: да»: .claude/settings.json исключён заранее — появился посреди сессии (установка плагина на проект), --check по-прежнему 0', () => {
  const dir = makeProject({ ...docsProject(), [XML]: GAMMA });
  assert.equal(fs.existsSync(path.join(dir, '.claude/settings.json')), false);
  hook(dir);
  assert.equal(isExcluded(excluded(dir), '.claude/settings.json'), true);
  fs.writeFileSync(path.join(dir, '.claude/settings.json'), '{ "enabledPlugins": {} }\n');
  const c = cli(dir, '--check');
  assert.equal(c.code, 0, c.stdout);
  assert.equal(hook(dir).stdout, '', 'на следующем старте добавлять нечего');
});

test('«Документы на сервере: да», нет .claude/.htaccess — хук создаёт его из шаблона project-init; --check не создаёт и называет', () => {
  const files = docsProject();
  delete files['.claude/.htaccess'];
  const dir = makeProject({ ...files, [XML]: GAMMA });
  const c = cli(dir, '--check');
  assert.equal(c.code, 1);
  assert.equal(c.stdout, 'Исключения PhpStorm: нет .claude/.htaccess; убрать — «ftp» — .claude; не хватает — «ftp» — ' + [...OPENED, ...TOOLS].join(', ') + '.\n');
  assert.equal(fs.existsSync(path.join(dir, '.claude/.htaccess')), false);
  assert.equal(xmlOf(dir), GAMMA);
  const r = hook(dir);
  assert.match(msg(r), /^\[kit\] Исключения PhpStorm: создан \.claude\/\.htaccess \(Require all denied\); убрано «ftp» — \.claude; добавлено «ftp» — /);
  assert.equal(fs.readFileSync(path.join(dir, '.claude/.htaccess'), 'utf8'), DENY);
  assert.equal(cli(dir, '--check').code, 0);
});

test('--check: нет .kit/.htaccess при «да» - код 1 с «нет .kit/.htaccess», файл не создаётся; хук создаёт его из шаблона', () => {
  const files = docsProject();
  delete files['.kit/.htaccess'];
  const dir = makeProject({ ...files, [XML]: GAMMA });
  const c = cli(dir, '--check');
  assert.equal(c.code, 1);
  assert.equal(c.stdout, 'Исключения PhpStorm: нет .kit/.htaccess; убрать — «ftp» — .claude; не хватает — «ftp» — ' + [...OPENED, ...TOOLS].join(', ') + '.\n');
  assert.equal(fs.existsSync(path.join(dir, '.kit/.htaccess')), false);
  assert.equal(xmlOf(dir), GAMMA);
  const r = hook(dir);
  assert.match(msg(r), /^\[kit\] Исключения PhpStorm: создан \.kit\/\.htaccess \(Require all denied\); убрано «ftp» — \.claude; добавлено «ftp» — /);
  assert.equal(fs.readFileSync(path.join(dir, '.kit/.htaccess'), 'utf8'), DENY);
  assert.equal(fs.readFileSync(path.join(dir, '.claude/.htaccess'), 'utf8'), OWN_DENY);
  assert.equal(cli(dir, '--check').code, 0);
});

test('«да», нет обоих .htaccess - хук создаёт оба до записи deployment.xml; не создался - deployment.xml не тронут', () => {
  const files = docsProject();
  delete files['.claude/.htaccess'];
  delete files['.kit/.htaccess'];
  const dir = makeProject({ ...files, [XML]: GAMMA });
  assert.match(cli(dir, '--check').stdout, /^Исключения PhpStorm: нет \.claude\/\.htaccess, \.kit\/\.htaccess; /);
  const r = hook(dir);
  assert.match(msg(r), /^\[kit\] Исключения PhpStorm: создан \.claude\/\.htaccess \(Require all denied\); создан \.kit\/\.htaccess \(Require all denied\); убрано «ftp» — \.claude; /);
  for (const f of ['.claude/.htaccess', '.kit/.htaccess']) assert.equal(fs.readFileSync(path.join(dir, f), 'utf8'), DENY, f);
  // .kit/.htaccess не создать (.kit - файл, а не папка) - исключения не меняются: .kit не открывается без защиты.
  const bad = makeProject({ '.claude/CLAUDE.md': paramsMd({ 'Документы на сервере': 'да' }), '.claude/.htaccess': OWN_DENY, '.kit': '', [XML]: GAMMA });
  const b = hook(bad);
  assert.match(msg(b), /не удалось создать \.kit\/\.htaccess/);
  assert.equal(xmlOf(bad), GAMMA);
});

test('«Документы на сервере: да»: .claude и .kit в «Не выкладывать» (ручная выкладка) в Excluded Paths не возвращаются; «нет» - .idea, .git, .claude, .kit', () => {
  const dir = makeProject({ ...docsProject({ 'Не выкладывать': '.idea, .git, .claude, .kit' }), [XML]: NO_BLOCK });
  hook(dir);
  assert.deepEqual(excluded(dir), ['.idea', '.git', ...OPENED, ...TOOLS]);
  assert.equal(hook(dir).stdout, '');
  const off = makeProject({ ...docsProject({ 'Документы на сервере': 'нет' }), [XML]: NO_BLOCK });
  hook(off);
  assert.deepEqual(excluded(off), ['.idea', '.git', '.claude', '.kit', ...TOOLS]);
  assert.equal(fs.existsSync(path.join(off, '.kit/.htaccess')), true, 'файлы заготовки на месте, хук их не трогает');
});

test('«Документы на сервере: да»: «Exclude items by name» отсекает документы — предупреждение при каждом старте, сам список не меняется', () => {
  const xml = GAMMA.replace('autoUpload="Always"', 'exclude=".svn;.idea;.git;*.md;docs;node_modules" autoUpload="Always"');
  const dir = makeProject({ ...docsProject(), [XML]: xml });
  const warn = '[kit] Документы на сервер не уедут: в «Exclude items by name» PhpStorm (Settings → Build, Execution, Deployment → Deployment → Options) '
    + 'есть *.md — из-за них не уезжают .claude/CLAUDE.md, .kit/progress.md. Уберите эти имена руками: список общий для всего проекта, kit его не меняет.';
  const first = msg(hook(dir));
  assert.ok(first.startsWith('[kit] Исключения PhpStorm: убрано «ftp» — .claude;'), first);
  assert.ok(first.endsWith('\n' + warn), first);
  assert.equal(msg(hook(dir)), warn, 'исключения на месте — остаётся предупреждение');
  assert.ok(xmlOf(dir).includes('exclude=".svn;.idea;.git;*.md;docs;node_modules"'));
  const off = makeProject({ ...docsProject({ 'Документы на сервере': 'нет' }), [XML]: xml });
  assert.doesNotMatch(msg(hook(off)), /не уедут/, 'параметр выключен — документы и не должны уезжать');
});

test('«Exclude items by name» с .kit - предупреждение, что документы не уедут', () => {
  const xml = GAMMA.replace('autoUpload="Always"', 'exclude=".svn;.idea;.git;.kit" autoUpload="Always"');
  const dir = makeProject({ ...docsProject(), [XML]: xml });
  hook(dir);
  assert.equal(msg(hook(dir)), '[kit] Документы на сервер не уедут: в «Exclude items by name» PhpStorm (Settings → Build, Execution, Deployment → Deployment → Options) '
    + 'есть .kit — из-за них не уезжают .kit. Уберите эти имена руками: список общий для всего проекта, kit его не меняет.');
});

test('«Claude по SSH» и «Документы на сервере: да»: PhpStorm не заливает — .claude и .kit остаются в Excluded Paths, .htaccess не создаются, предупреждения про имена нет (этап 35)', () => {
  const xml = GAMMA.replace('autoUpload="Always"', 'exclude=".svn;.idea;.git;*.md;docs;node_modules" autoUpload="Always"');
  const files = docsProject({ 'Выкладка': 'Claude по SSH' });
  delete files['.claude/.htaccess'];
  delete files['.kit/.htaccess'];
  const dir = makeProject({ ...files, [XML]: xml });
  const m = msg(hook(dir));
  assert.doesNotMatch(m, /не уедут|убрано|создан/);
  assert.ok(excluded(dir).includes('.claude'));
  assert.ok(excluded(dir).includes('.kit'));
  for (const f of ['.claude/.htaccess', '.kit/.htaccess']) assert.equal(fs.existsSync(path.join(dir, f)), false, f);
});

test('--check: 1 — не хватает (файл не меняется), 0 — после записи; 2 — не разобран; --also без значения', () => {
  const dir = makeProject({ [XML]: NO_BLOCK });
  const miss = cli(dir, '--check', '--also', '.gitignore, local/modules');
  assert.equal(miss.code, 1);
  assert.equal(miss.stdout, 'Исключения PhpStorm: не хватает — «ftp» — .idea, .git, .claude, .kit, .gitignore, local/modules, .superpowers, .worktrees, docs/superpowers.\n');
  assert.equal(xmlOf(dir), NO_BLOCK);
  const bare = cli(dir, '--also', '--check');
  assert.equal(bare.code, 1, '--also без значения: --check — флаг, а не путь');
  assert.equal(bare.stdout, 'Исключения PhpStorm: не хватает — «ftp» — .idea, .git, .claude, .kit, .superpowers, .worktrees, docs/superpowers.\n');
  const write = cli(dir, '--also', '.gitignore, local/modules');
  assert.equal(write.code, 0);
  assert.match(write.stdout, /добавлено «ftp» — \.idea, \.git, \.claude, \.kit, \.gitignore, local\/modules/);
  const ok = cli(dir, '--check', '--also', '.gitignore, local/modules');
  assert.equal(ok.code, 0);
  assert.match(ok.stdout, /Исключения PhpStorm на месте: ftp\./);
  const broken = cli(makeProject({ [XML]: BROKEN }), '--check');
  assert.equal(broken.code, 2);
});

test('без --hook: работает и вне kit-проекта; нет настроек выкладки — код 0 с пояснением', () => {
  const dir = makeProject({ [XML]: GAMMA });
  const r = cli(dir);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /добавлено «ftp» — \.kit, \.superpowers, \.worktrees, docs\/superpowers\./);
  assert.match(cli(dir).stdout, /на месте: ftp/);
  const none = cli(makeProject({ 'index.php': '' }), '--check');
  assert.equal(none.code, 0);
  assert.match(none.stdout, /Настроек выкладки PhpStorm нет/);
});

test('plainPath: маски, «кроме», абсолютные и наружу — не пути; ./ снимается', () => {
  assert.equal(plainPath('/bitrix/'), 'bitrix');
  assert.equal(plainPath('local\\modules'), 'local/modules');
  assert.equal(plainPath('./local/modules'), 'local/modules');
  assert.equal(plainPath('.\\.claude'), '.claude');
  for (const bad of ['*.back*', 'upload/ (кроме upload/docs/)', 'a?b', '[ab]', 'C:\\x', '../y', 'a/../b', '.', './', '', '  ']) {
    assert.equal(plainPath(bad), null, bad);
  }
});

// ---------- 47.8в: одновременный старт сессий — повтор переименования, без ложного «не удалось записать» ----------

const { run: runExclude } = require('../plugins/kit/scripts/phpstorm-exclude');

// fs.renameSync на время fn: act(from, to, n) — что сделать на n-м вызове: 'ok' — переименовать, 'fail' — EPERM,
// 'neighbour' — переименовать (тот же файл записала соседняя сессия) и всё равно EPERM.
function withRename(act, fn) {
  const real = fs.renameSync;
  let n = 0;
  fs.renameSync = (from, to) => {
    const a = act(++n);
    if (a !== 'fail') real(from, to);
    if (a !== 'ok') throw Object.assign(new Error('EPERM: operation not permitted, rename'), { code: 'EPERM' });
  };
  try {
    return fn(() => n);
  } finally {
    fs.renameSync = real;
  }
}

test('запись: EPERM дважды, затем переименование проходит — исключения добавлены, временного файла нет (47.8в)', () => {
  const dir = makeProject({ '.kit/progress.md': progressMd(), [XML]: BETA });
  const r = withRename((n) => (n <= 2 ? 'fail' : 'ok'), (calls) => {
    const res = runExclude(dir, { hook: true });
    assert.equal(calls(), 3);
    return res;
  });
  assert.equal(r.code, 0);
  assert.match(r.lines.join('\n'), /^\[kit\] Исключения PhpStorm: добавлено «ftp» — \.claude, \.kit, /);
  assert.deepEqual(excluded(dir).slice(-5), ['.claude', '.kit', ...TOOLS]);
  assert.deepEqual(fs.readdirSync(path.join(dir, '.idea')), ['deployment.xml']);
});

test('запись не удалась, но исключения уже на месте (их записала соседняя сессия) — тишина, код 0; не на месте — «не удалось записать», как раньше (47.8в)', () => {
  const dir = makeProject({ '.kit/progress.md': progressMd(), [XML]: BETA });
  const quiet = withRename(() => 'neighbour', () => runExclude(dir, { hook: true }));
  assert.deepEqual(quiet, { code: 0, lines: [] });
  assert.deepEqual(excluded(dir).slice(-5), ['.claude', '.kit', ...TOOLS]);
  const cliQuiet = makeProject({ '.kit/progress.md': progressMd(), [XML]: BETA });
  const c = withRename(() => 'neighbour', () => runExclude(cliQuiet, {}));
  assert.equal(c.code, 0);
  assert.doesNotMatch(c.lines.join('\n'), /не удалось записать/);
  const other = makeProject({ '.kit/progress.md': progressMd(), [XML]: BETA });
  const loud = withRename(() => 'fail', (calls) => {
    const res = runExclude(other, { hook: true });
    assert.equal(calls(), 6, 'первая попытка и 5 повторов');
    return res;
  });
  assert.equal(loud.code, 2);
  assert.match(loud.lines[0], /^\[kit\] Исключения PhpStorm: не удалось записать \.idea\/deployment\.xml \(EPERM\) — добавьте в Excluded Paths руками: «ftp» — \.claude/);
  assert.equal(xmlOf(other), BETA);
  assert.deepEqual(fs.readdirSync(path.join(other, '.idea')), ['deployment.xml'], 'временный файл удалён');
});
