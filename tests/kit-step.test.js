'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { gitRepo, git, writeFiles, runScript, makeProject } = require('./helpers');
const { paramsMd, journalFiles } = require('./fixtures');
const { foldFiles } = require('../plugins/kit/scripts/kit-step');

const FAKE = path.join(__dirname, 'fake-ssh.js');
const INBOX = '.kit/inbox.jsonl';
const PARAMS = { 'Режим': 'общий', 'Окружение': 'прод', 'Выкладка': 'вручную', 'Не коммитить': 'secret/' };
const repo = (params = {}) => gitRepo({ '.claude/CLAUDE.md': paramsMd({ ...PARAMS, ...params }), ...journalFiles(), 'a.php': '1', 'old.txt': 'старый\n' });
const step = (dir, args = []) => runScript('kit-step.js', { args, cwd: dir, env: { KIT_SSH: FAKE } });
const entry = (o) => JSON.stringify({ ts: '2026-10-20T10:00:00.000Z', session: 's', header: 'h', multiSelect: false, own: false, ...o });

// Раздел вывода: от заголовка до пустой строки.
function block(out, title) {
  const i = out.indexOf(title);
  assert.ok(i >= 0, 'нет раздела «' + title + '»:\n' + out);
  const rest = out.slice(i);
  const end = rest.indexOf('\n\n');
  return end < 0 ? rest : rest.slice(0, end);
}

test('файлы шага: кириллица и переименование — в кавычках, при переименовании оба пути; напоминание о закрытии этапа', () => {
  const dir = repo();
  writeFiles(dir, { 'a.php': '2', 'папка/новый файл.php': 'n' });
  git(dir, 'mv', 'old.txt', 'new.txt');
  const r = step(dir, ['36.5']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const files = block(r.stdout, 'Файлы шага');
  assert.ok(files.includes('"a.php"'), files);
  assert.ok(files.includes('"папка/новый файл.php"'), files);
  assert.ok(files.includes('"old.txt" "new.txt"'), files);
  assert.match(r.stdout, /reference\/stage-close\.md/);
});

test('путь из «Не коммитить» и .idea — в «Не пойдут в коммит», а не в файлах шага', () => {
  const dir = repo();
  writeFiles(dir, { 'a.php': '2', 'secret/key.txt': 'k', '.idea/workspace.xml': '<x/>' });
  const r = step(dir);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.doesNotMatch(block(r.stdout, 'Файлы шага'), /secret\/|\.idea/);
  const skip = block(r.stdout, 'Не пойдут в коммит');
  assert.ok(skip.includes('secret/key.txt'), skip);
  assert.ok(skip.includes('.idea/workspace.xml'), skip);
});

test('700 файлов (больше 32 000 знаков): запрещённый путь найден, список свёрнут в папки, kit-commit.js принимает его как есть (с 3.2.0)', () => {
  const dir = repo();
  const many = {};
  for (let i = 0; i < 700; i++) many[`copy/tpl/components/c${i}/template-${'x'.repeat(24)}.php`] = String(i);
  writeFiles(dir, { ...many, 'a.php': '2', 'mix/ok.php': 'ok', 'mix/.idea/x.xml': '<x/>' });
  const r = step(dir);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const files = block(r.stdout, 'Файлы шага');
  assert.match(files, /^Файлы шага \(702, свёрнуты в 3 пути/, files);
  assert.match(files, /^ {2}"copy" — папка, файлов: 700$/m);
  assert.match(files, /^ {2}"a\.php"$/m);
  assert.match(files, /^ {2}"mix\/ok\.php"$/m, 'папка с запрещённым файлом не сворачивается');
  assert.ok(block(r.stdout, 'Не пойдут в коммит').includes('mix/.idea/x.xml'));
  const args = [...files.matchAll(/^ {2}"([^"]+)"/gm)].map((m) => m[1]);
  const c = runScript('kit-commit.js', { args: ['--', ...args], input: '41.2: копия\n', cwd: dir,
    env: { GIT_AUTHOR_NAME: 'kit', GIT_AUTHOR_EMAIL: 'kit@test.local', GIT_COMMITTER_NAME: 'kit', GIT_COMMITTER_EMAIL: 'kit@test.local' } });
  assert.equal(c.code, 0, c.stdout + c.stderr);
  assert.equal(git(dir, 'diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD').trim().split('\n').length, 702);
  assert.match(git(dir, 'status', '--porcelain'), /^\?\? mix\/\.idea\/$/m, 'запрещённое осталось вне коммита');
});

test('foldFiles: короткий список — как есть; переименование не сворачивается и держит свою папку', () => {
  const short = [['a/b.php'], ['a/c.php']];
  assert.deepEqual(foldFiles(short, new Map()), short.map((f) => ({ args: f, n: 1 })));
  const long = Array.from({ length: 400 }, (_, i) => [`d/e/f${i}-${'y'.repeat(20)}.php`]);
  const res = foldFiles([...long, ['d/old.php', 'd/new.php'], ['z.php']], new Map());
  assert.deepEqual(res, [{ args: ['d/e'], n: 400 }, { args: ['d/old.php', 'd/new.php'], n: 1 }, { args: ['z.php'], n: 1 }]);
});

test('входящие: выбранный вариант — «почему» из описания, «что отвергли» — другие через «; »; свой ответ; заметка — NOTES; входящих: 3', () => {
  const dir = repo();
  writeFiles(dir, { [INBOX]: [
    entry({ question: 'Где хранить снимки?', answer: 'Локально (Рекомендую)', options: [
      { label: 'Локально (Рекомендую)', description: 'не в git и не на сервере' }, { label: 'В git', description: 'видны всем' }, { label: 'На сервере', description: '' }] }),
    entry({ question: 'Как назвать?', answer: 'kit-journal', own: true, options: [{ label: 'journal', description: '' }, { label: 'docs', description: '' }] }),
    JSON.stringify({ ts: '2026-10-20T11:00:00.000Z', type: 'note', text: 'Отчёт заказчику: 2026-10-20' }),
  ].join('\n') + '\n' });
  const r = step(dir);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const inbox = block(r.stdout, 'Входящие');
  assert.ok(inbox.includes('- 2026-10-20 | Где хранить снимки? → Локально | не в git и не на сервере | В git; На сервере | пользователь'), inbox);
  assert.ok(inbox.includes('- 2026-10-20 | Как назвать? → kit-journal (свой ответ) | — | journal; docs | пользователь'), inbox);
  assert.ok(inbox.includes('NOTES:\n- Отчёт заказчику: 2026-10-20'), inbox);
  assert.match(inbox, /\nвходящих: 3$/);
});

test('«Claude по SSH»: итог сухого прогона ssh-deploy.js и указание reference/ssh.md; нечего заливать — без указания', () => {
  const dir = repo({ 'Выкладка': 'Claude по SSH', 'SSH прод': 'ok:/srv/site' });
  writeFiles(dir, { 'a.php': '2', 'b.php': 'новый' });
  const r = step(dir);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\nвыкладка: Claude по SSH — Залить 2, Удалить 0; порядок SSH — прочитай reference\/ssh\.md\n/);
  const clean = step(repo({ 'Выкладка': 'Claude по SSH', 'SSH прод': 'ok:/srv/site' }));
  assert.equal(clean.code, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /\nвыкладка: Claude по SSH — Нечего заливать\n/);
  assert.match(clean.stdout, /\nдокументы на сервере: нет\n/);
});

test('удалённый репозиторий без ветки — «первая отправка»; без параметра — «—»', () => {
  const bare = makeProject();
  git(bare, 'init', '-q', '--bare');
  const dir = repo({ 'Удалённый репозиторий': 'origin' });
  git(dir, 'remote', 'add', 'origin', bare);
  const r = step(dir);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\nудалённый репозиторий: origin — первая отправка\n/);
  assert.match(step(repo()).stdout, /\nудалённый репозиторий: —\n/);
});

test('старый формат — код 2 и сообщение о переезде; не kit-проект — код 2; лишний аргумент — код 4', () => {
  const r = step(repo({ 'Окружение': 'дев+прод' }));
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /в старом формате \(Окружение: дев\+прод\) — до работы предложи пользователю \/kit:project-init/);
  assert.equal(step(gitRepo({ 'a.txt': '1' })).code, 2);
  assert.equal(step(repo(), ['36.5', 'лишний']).code, 4);
});

test('журнал в .claude/docs без параметра «Журнал» - код 2 о переезде на kit 4.0, а не «журнала нет» (51.2)', () => {
  const r = step(gitRepo({ '.claude/CLAUDE.md': paramsMd({ 'Режим': 'общий' }), ...journalFiles(undefined, '.claude/docs') }));
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /журнал не в \.kit\) — до работы предложи пользователю \/kit:project-init: переезд на формат kit 4\.0/);
  assert.doesNotMatch(r.stderr, /журнала .* нет/);
});

test('«Claude по SSH» без параметра «SSH прод» — код 2: сухой прогон ssh-deploy.js не прошёл, шаг не закрыть (финальная проверка, I3)', () => {
  const dir = repo({ 'Выкладка': 'Claude по SSH' });
  writeFiles(dir, { 'a.php': '2' });
  const r = step(dir);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /сухой прогон ssh-deploy\.js не прошёл \(код 2\).*SSH прод/);
});

test('git status без замка индекса (--no-optional-locks): у файла новое время изменения — индекс kit-step.js не переписан (47.8в)', () => {
  const dir = repo();
  writeFiles(dir, { 'b.php': 'новый' });
  const old = new Date('2001-01-01T00:00:00Z');
  fs.utimesSync(path.join(dir, 'a.php'), old, old); // содержимое то же — обычный git status обновил бы индекс
  const index = path.join(dir, '.git', 'index');
  const before = fs.readFileSync(index);
  const r = step(dir);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.ok(fs.readFileSync(index).equals(before), 'индекс переписан');
});

test('снимок базы (4.2.0): есть .kit/db - строка «база: снимок включён» в «Режим»; нет папки - строки нет', () => {
  const dir = repo({ 'Режим': 'bitrix' });
  const before = step(dir, ['54.4']);
  assert.equal(before.code, 0, before.stdout + before.stderr);
  assert.doesNotMatch(before.stdout, /база: снимок включён/);
  writeFiles(dir, { '.kit/db/sites.json': '[]\n' });
  const r = step(dir, ['54.4']);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(block(r.stdout, 'Режим:'), /^база: снимок включён - шаг менял базу Битрикса\? прочитай reference\/db\.md$/m);
});
