#!/usr/bin/env node
'use strict';
// Переезд проекта на kit 4.0 (с 4.0.0): документы и служебные файлы kit - из защищённой папки .claude в .kit, одним
// коммитом, с историей git (переименования) и с незакоммиченной работой: она остаётся незакоммиченной, по новым путям.
// Запуск в корне проекта, из Bash (раздел переезда /kit:project-init):
//   node kit-migrate.js --check           что куда переедет, что останется незакоммиченным, препятствия; ничего не меняет
//   node kit-migrate.js --go --id <ID>    перенести и закоммитить, сообщение «<ID>: переезд на kit 4.0 - документы kit в .kit/»
// Пути: .claude/docs/X → .kit/X (снимки .claude/docs/visual/ → .kit/visual/), .claude/scripts/X → .kit/scripts/X,
// .claude/kit-inbox.jsonl → .kit/inbox.jsonl (есть оба - строки старого, затем нового), .claude/kit-prod.json → .kit/prod.json.
// Порядок --go: .kit/.htaccess из шаблона (если его нет) - первым, раньше документов → файлы на диске (сбой - перенесённое
// возвращается на место, git не тронут) → рабочие копии .claude/CLAUDE.md («Журнал», «План выкладки», «Не выкладывать»
// + .kit, «Версия kit») и .gitignore (старые строки .claude/docs и .claude/scripts - долой, строки .kit - дописать; нет файла -
// создаётся) → индекс одной командой: переименования отслеживаемых (содержимое HEAD - правки остаются в рабочей копии),
// .kit/.htaccess и те же правки .claude/CLAUDE.md и .gitignore в их версиях из HEAD (прочие незакоммиченные правки этих
// файлов остаются незакоммиченными) → пустые .claude/docs и .claude/scripts удаляются → secret-scan.js --cached →
// git commit без путей (только индекс) → самопроверка: в коммите только переименования, M .claude/CLAUDE.md и .gitignore,
// A .kit/.htaccess (и .gitignore, если его не было); изменённые и неотслеживаемые файлы в git status - те же, что до
// переезда, по новым путям. В конце - хеш коммита переезда и коммита до переезда (база для ssh-deploy.js --docs --go --base).
// Пути .claude/docs в тексте правил .claude/CLAUDE.md скрипт не трогает - это правка Claude с согласия пользователя.
// Коды: 0 - перенесено и проверено (--go) или нечего переносить; 1 - есть что переносить (--check);
// 2 - нельзя, ничего не изменено: не kit-проект, нет git или запуск не из корня, нет коммитов, в индексе подготовленные
// изменения, в .kit есть отслеживаемые файлы или progress.md, путь в .kit уже занят, есть и .claude/kit-prod.json, и
// .kit/prod.json, после переноса git перестал бы видеть неотслеживаемый файл; либо (--go) secret-scan.js --cached нашёл
// секрет или запрещённый путь - коммита нет, файлы уже перенесены, индекс оставлен как есть (в выводе - как вернуть);
// 3 - сбой посреди --go (в выводе - что сделано и как вернуть) или коммит есть, а самопроверка нашла расхождение
// (историю не чинит: reset и amend не выполняются); 4 - аргументы.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { kitInfo, KIT_DIR } = require('./lib/project');
const { splitList } = require('./lib/params');
const { renameRetry } = require('./lib/atomic');

const SCAN = path.join(__dirname, 'secret-scan.js');
const DENY = path.join(__dirname, '..', 'skills', 'project-init', 'templates', 'htaccess-deny');
const PLUGIN_JSON = path.join(__dirname, '..', '.claude-plugin', 'plugin.json');
const USAGE = 'Использование: node kit-migrate.js --check | --go --id <ID шага>';

const CLAUDE_MD = '.claude/CLAUDE.md';
const GITIGNORE = '.gitignore';
const OLD_DOCS = '.claude/docs/';
const OLD_SCRIPTS = '.claude/scripts/';
const OLD_INBOX = '.claude/kit-inbox.jsonl';
const OLD_PROD = '.claude/kit-prod.json';
// Пути для git ls-files: обе старые папки и два служебных файла.
const OLD_PATHS = [OLD_DOCS.slice(0, -1), OLD_SCRIPTS.slice(0, -1), OLD_INBOX, OLD_PROD];
// Только локально, в git не идут: после переезда их скрывают эти строки .gitignore.
const KIT_IGNORE = ['visual/', 'inbox.jsonl', 'prod.json'].map((n) => '/' + KIT_DIR + '/' + n);
const KIT_IGNORE_NOTE = '# Служебные файлы kit - только локально: снимки /kit:visual, входящие ответы, отметка /kit:sync';
// Имена, которые защита приложения проверяет в любой папке: в .kit их не бывает (спек, Т-1).
const FORBIDDEN_NAMES = ['claude.md', 'claude.local.md', 'agents.md'];
// Строк «откуда → куда» больше - сворачиваются по папкам; длинные списки обрезаются.
const LIST_MAX = 40;
const WIN = process.platform === 'win32';

// ---------- Пути, параметры, .gitignore (без git) ----------

// Старый путь kit → новый (от корня проекта, с «/»); не путь kit 3.x - null.
function mapPath(rel) {
  const p = String(rel).replace(/\\/g, '/').replace(/^\.\//, '');
  if (p.startsWith(OLD_DOCS) && p.length > OLD_DOCS.length) return KIT_DIR + '/' + p.slice(OLD_DOCS.length);
  if (p.startsWith(OLD_SCRIPTS) && p.length > OLD_SCRIPTS.length) return KIT_DIR + '/scripts/' + p.slice(OLD_SCRIPTS.length);
  if (p === OLD_INBOX) return KIT_DIR + '/inbox.jsonl';
  if (p === OLD_PROD) return KIT_DIR + '/prod.json';
  return null;
}

// Снимки, входящие и отметка /kit:sync: после переезда git их не видит (строки KIT_IGNORE).
const isKitLocal = (p) => p === KIT_DIR + '/inbox.jsonl' || p === KIT_DIR + '/prod.json' || p.startsWith(KIT_DIR + '/visual/');

// Текст → BOM и строки без «\n»; «\r» остаётся у строки - перевод строки каждой строки сохраняется.
function splitText(text) {
  const s = String(text);
  const bom = s.charCodeAt(0) === 0xfeff ? s[0] : '';
  return { bom, parts: (bom ? s.slice(1) : s).split('\n') };
}
const bare = (part) => part.replace(/\r$/, '');
const crOf = (part) => (part.endsWith('\r') ? '\r' : '');
const lf = (s) => String(s).replace(/\r\n/g, '\n');

const SECTION_RE = /^##\s+Параметры для агентов\s*$/;
// Как в lib/params.js, но с частями строки - чтобы собрать её обратно без других изменений.
const PARAM_RE = /^(\s*[-*]\s+)([^:`]+?)(:\s*)(.*?)(\s*)$/;

function mapValue(value) {
  const ticked = /^`[^`]*`$/.test(value);
  const mapped = mapPath(ticked ? value.slice(1, -1).trim() : value);
  if (!mapped) return value;
  return ticked ? '`' + mapped + '`' : mapped;
}

function withKit(value) {
  const items = splitList(value);
  if (items.some((i) => i.replace(/^\/+|\/+$/g, '').toLowerCase() === KIT_DIR)) return value;
  return items.length ? value + ', ' + KIT_DIR : KIT_DIR;
}

// Параметры в разделе «Параметры для агентов»: «Журнал» и «План выкладки» внутри .claude/docs - на .kit, «Не выкладывать»
// + .kit, «Версия kit» - version (нет строки - дописывается после последнего параметра). → { text, changes }.
function editParams(text, version) {
  const { bom, parts } = splitText(text);
  const changes = [];
  const start = parts.findIndex((p) => SECTION_RE.test(bare(p).trim()));
  if (start < 0) return { text: String(text), changes };
  let end = parts.findIndex((p, i) => i > start && /^#{1,2}\s/.test(p));
  if (end < 0) end = parts.length;
  let last = -1;
  let hasVersion = false;
  for (let i = start + 1; i < end; i++) {
    const m = PARAM_RE.exec(bare(parts[i]));
    if (!m) continue;
    last = i;
    const key = m[2].trim().toLowerCase();
    let v = m[4];
    if (key === 'журнал' || key === 'план выкладки') v = mapValue(v);
    else if (key === 'не выкладывать') v = withKit(v);
    else if (key === 'версия kit') {
      hasVersion = true;
      if (version) v = version;
    }
    if (v === m[4]) continue;
    parts[i] = m[1] + m[2] + m[3] + v + m[5] + crOf(parts[i]);
    changes.push(`${m[2].trim()}: ${m[4] || '(пусто)'} → ${v}`);
  }
  if (version && !hasVersion && last >= 0) {
    parts.splice(last + 1, 0, '- Версия kit: ' + version + crOf(parts[last]));
    changes.push(`Версия kit: (нет) → ${version}`);
  }
  return { text: bom + parts.join('\n'), changes };
}

const rewriteParams = (text, version) => editParams(text, version).text;

// Строки kit 3.x: исключения «!» для .claude/docs и .claude/scripts и скрытие снимков .claude/docs/visual.
const OLD_IGNORE = [/^!\/?\.claude\/(?:docs|scripts)(?:\/(?:\*\*?)?)?$/, /^\/?\.claude\/docs\/visual(?:\/(?:\*\*?)?)?$/];
const isOldIgnore = (line) => OLD_IGNORE.some((re) => re.test(line.trim()));
const ignoreKey = (line) => '/' + line.trim().replace(/^\/+/, '').replace(/\/+$/, '');

// .gitignore: старые строки - долой (абзац, где кроме них только комментарий, - целиком), строки KIT_IGNORE, которых нет, -
// в конец, одним абзацем. → { text, removed, added }.
function editGitignore(text) {
  const { bom, parts } = splitText(text);
  const cr = parts.some((p) => p.endsWith('\r')) ? '\r' : '';
  const blank = (i) => !bare(parts[i]).trim();
  const drop = new Set();
  for (let i = 0; i < parts.length;) {
    if (blank(i)) {
      i++;
      continue;
    }
    let j = i;
    while (j < parts.length && !blank(j)) j++;
    const idx = [];
    for (let k = i; k < j; k++) idx.push(k);
    const old = idx.filter((k) => isOldIgnore(bare(parts[k])));
    if (old.length && idx.every((k) => old.includes(k) || bare(parts[k]).trim().startsWith('#'))) {
      idx.forEach((k) => drop.add(k));
      // Вместе с пустой строкой после абзаца; последний абзац - с пустой строкой перед ним (конец файла не трогаем).
      if (j < parts.length - 1) drop.add(j);
      else if (i > 0) drop.add(i - 1);
    } else {
      old.forEach((k) => drop.add(k));
    }
    i = j;
  }
  const removed = [...drop].filter((k) => isOldIgnore(bare(parts[k]))).map((k) => bare(parts[k]).trim());
  const out = parts.filter((_, k) => !drop.has(k));
  const have = new Set(out.map(bare).filter((l) => l.trim() && !l.trim().startsWith('#')).map(ignoreKey));
  const added = KIT_IGNORE.filter((l) => !have.has(ignoreKey(l)));
  if (added.length) {
    while (out.length && !bare(out[out.length - 1]).trim()) out.pop();
    if (out.length) out.push(cr);
    const block = added.length === KIT_IGNORE.length ? [KIT_IGNORE_NOTE, ...added] : added;
    out.push(...block.map((l) => l + cr), '');
  }
  return { text: bom + out.join('\n'), removed, added };
}

const rewriteGitignore = (text) => editGitignore(text).text;

// ---------- git и файлы ----------

function git(dir, args, input) {
  const r = spawnSync('git', ['-c', 'core.quotepath=false', ...args], {
    cwd: dir, encoding: 'utf8', input: input === undefined ? '' : input, maxBuffer: 512 * 1024 * 1024, windowsHide: true,
  });
  if (r.error) return { code: -1, stdout: '', out: r.error.message };
  return { code: r.status, stdout: r.stdout || '', out: ((r.stdout || '') + (r.stderr || '')).trim() };
}

function gitOk(dir, args, input) {
  const r = git(dir, args, input);
  if (r.code !== 0) throw new Error(`git ${args[0]}: ${r.out || 'код ' + r.code}`);
  return r.stdout;
}

// Чужой index.lock (git status соседней сессии, PhpStorm) - до 3 повторов через 0,5 с, как в kit-commit.js;
// safe() - можно ли повторять (для git commit - HEAD прежний, то есть коммита не было).
const LOCK_RETRIES = 3;
const LOCK_PAUSE_MS = 500;
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function gitLocked(dir, args, input, safe = () => true) {
  let r = git(dir, args, input);
  for (let i = 0; i < LOCK_RETRIES && r.code !== 0 && /index\.lock/.test(r.out) && safe(); i++) {
    sleep(LOCK_PAUSE_MS);
    r = git(dir, args, input);
  }
  return r;
}

const split0 = (s) => s.split('\0').filter(Boolean);
const key = (p) => (WIN ? p.toLowerCase() : p);

// Записи индекса (стадия 0): { mode, sha, path }.
function lsStage(dir, paths) {
  return split0(gitOk(dir, ['ls-files', '-s', '-z', '--', ...paths])).map((e) => {
    const m = /^(\d+) ([0-9a-f]+) (\d)\t([\s\S]*)$/.exec(e);
    return m && m[3] === '0' ? { mode: m[1], sha: m[2], path: m[4] } : null;
  }).filter(Boolean);
}

// git status до и после переезда: путь → XY (без переименований: индекс в обоих случаях совпадает с HEAD).
function statusMap(dir) {
  const map = new Map();
  for (const e of split0(gitOk(dir, ['--no-optional-locks', 'status', '--porcelain=v1', '-z', '-uall', '--no-renames']))) {
    if (e.length > 3) map.set(e.slice(3), e.slice(0, 2));
  }
  return map;
}

// Какие пути скрыл бы .gitignore (правила как сейчас; индекс не смотрим - пути ещё не существуют).
function checkIgnore(dir, paths) {
  if (!paths.length) return new Set();
  const r = git(dir, ['check-ignore', '--no-index', '-z', '--stdin'], paths.join('\0') + '\0');
  if (r.code !== 0 && r.code !== 1) throw new Error('git check-ignore: ' + r.out);
  return new Set(split0(r.stdout));
}

const hashBlob = (dir, buf) => gitOk(dir, ['hash-object', '-w', '--no-filters', '--stdin'], buf).trim();

function lexists(abs) {
  try {
    fs.lstatSync(abs);
    return true;
  } catch (e) {
    return false;
  }
}

function isFile(abs) {
  try {
    return !fs.lstatSync(abs).isDirectory();
  } catch (e) {
    return false;
  }
}

// Файлы и ссылки под папкой rel (пути от корня с «/»), без перехода по ссылкам.
function walkFiles(dir, rel, out = []) {
  let ents;
  try {
    ents = fs.readdirSync(path.join(dir, rel), { withFileTypes: true });
  } catch (e) {
    return out;
  }
  for (const e of ents) {
    const r = rel + '/' + e.name;
    if (e.isDirectory()) walkFiles(dir, r, out);
    else out.push(r);
  }
  return out;
}

// Пустые папки снизу вверх; папка с файлами остаётся. → true, если папки больше нет.
function pruneEmpty(abs) {
  let st;
  try {
    st = fs.lstatSync(abs);
  } catch (e) {
    return true;
  }
  if (!st.isDirectory()) return false;
  let empty = true;
  for (const name of fs.readdirSync(abs)) if (!pruneEmpty(path.join(abs, name))) empty = false;
  if (!empty) return false;
  try {
    fs.rmdirSync(abs);
    return true;
  } catch (e) {
    return false;
  }
}

function samePath(a, b) {
  const real = (p) => {
    let r = path.resolve(p);
    try {
      r = fs.realpathSync.native(r);
    } catch (e) {
      // как есть
    }
    return WIN ? r.toLowerCase() : r;
  };
  return real(a) === real(b);
}

function kitVersion() {
  try {
    return JSON.parse(fs.readFileSync(PLUGIN_JSON, 'utf8')).version || null;
  } catch (e) {
    return null;
  }
}

const cap = (list) => (list.length > LIST_MAX ? [...list.slice(0, LIST_MAX), `… и ещё ${list.length - LIST_MAX}`] : list);
const brief = (list) => (list.length > 5 ? list.slice(0, 5).join(', ') + ` и ещё ${list.length - 5}` : list.join(', '));
const LABEL = { ' M': 'изменён', ' D': 'удалён', ' T': 'сменил тип', '??': 'не в git' };
const label = (xy) => LABEL[xy] || xy.trim();

// ---------- Обзор: что переедет, препятствия, ожидаемый git status ----------

// .claude/CLAUDE.md или .gitignore: рабочая копия и версия из HEAD (индекс без подготовленных изменений - это она же),
// обе - после правки edit.
function fileState(dir, rel, edit) {
  const entry = lsStage(dir, [rel]).find((e) => e.path === rel);
  const st = { rel, tracked: Boolean(entry), exists: isFile(path.join(dir, rel)) };
  if (st.exists) {
    st.work = fs.readFileSync(path.join(dir, rel), 'utf8');
    st.workEdit = edit(st.work);
  }
  if (entry) {
    st.mode = entry.mode;
    st.head = gitOk(dir, ['cat-file', 'blob', entry.sha]);
    st.headEdit = edit(st.head);
  }
  st.workChanged = st.exists && st.workEdit.text !== st.work;
  st.headChanged = st.tracked && st.headEdit.text !== st.head;
  return st;
}

function survey(dir, info, version) {
  const abs = (rel) => path.join(dir, rel);
  const obstacles = [];

  const tracked = lsStage(dir, OLD_PATHS).filter((e) => mapPath(e.path));
  const trackedKeys = new Set(tracked.map((e) => key(e.path)));
  const untracked = new Set(split0(gitOk(dir, ['ls-files', '-o', '--exclude-standard', '-z', '--', ...OLD_PATHS])));
  const moves = tracked.map((e) => ({ src: e.path, dst: mapPath(e.path), kind: 'tracked', mode: e.mode, sha: e.sha, exists: lexists(abs(e.path)) }));
  const disk = [...walkFiles(dir, OLD_DOCS.slice(0, -1)), ...walkFiles(dir, OLD_SCRIPTS.slice(0, -1)), ...[OLD_INBOX, OLD_PROD].filter((f) => isFile(abs(f)))];
  for (const f of disk) {
    if (trackedKeys.has(key(f)) || !mapPath(f)) continue;
    moves.push({ src: f, dst: mapPath(f), kind: untracked.has(f) ? 'untracked' : 'ignored', exists: true });
  }
  moves.sort((a, b) => (a.src < b.src ? -1 : a.src > b.src ? 1 : 0));

  const inbox = moves.find((m) => m.src === OLD_INBOX);
  if (inbox && inbox.kind !== 'tracked' && lexists(abs(info.inboxRel))) inbox.merge = true;
  const htMove = moves.find((m) => m.dst === info.htaccessRel);
  const htaccessCreate = !htMove && !lexists(abs(info.htaccessRel));
  const stageHtaccess = !(htMove && htMove.kind === 'tracked');

  const p = info.params;
  const paramsOld = Boolean(mapPath(p.get('Журнал', '')) || mapPath(p.get('План выкладки', '')));

  const staged = split0(gitOk(dir, ['diff', '--cached', '--name-only', '-z']));
  if (staged.length) {
    obstacles.push(`в индексе подготовленные изменения (${brief(staged)}) - переезд коммитит индекс целиком: закоммить их шагом `
      + 'или убери из индекса (git restore --staged <путь>, правка останется в рабочей копии)');
  }
  const kitTracked = split0(gitOk(dir, ['ls-files', '-z', '--', KIT_DIR]));
  if (kitTracked.length) obstacles.push(`в ${KIT_DIR} уже есть отслеживаемые файлы (${brief(kitTracked)}) - переезд уже был или папка занята`);
  const kitJournal = KIT_DIR + '/progress.md';
  if (lexists(abs(kitJournal))) obstacles.push(`уже есть ${kitJournal} - журнал в ${KIT_DIR} уже заведён`);
  if (lexists(abs(OLD_PROD)) && lexists(abs(info.prodMarkRel))) {
    obstacles.push(`есть и ${OLD_PROD}, и ${info.prodMarkRel} - две отметки /kit:sync: оставь нужную (обычно свежую), вторую убери`);
  }
  const seen = new Map();
  for (const m of moves) {
    if (FORBIDDEN_NAMES.includes(path.posix.basename(m.src).toLowerCase())) {
      obstacles.push(`${m.src}: в ${KIT_DIR} не бывает файлов CLAUDE.md, CLAUDE.local.md, AGENTS.md (их имена проверяет защита приложения) - переименуй до переезда`);
    }
    const k = key(m.dst);
    if (seen.has(k)) obstacles.push(`${seen.get(k)} и ${m.src} переезжают в один путь ${m.dst}`);
    else seen.set(k, m.src);
    if (!m.merge && m.src !== OLD_PROD && m.dst !== kitJournal && lexists(abs(m.dst))) obstacles.push(`${m.dst} уже есть - сюда переезжает ${m.src}`);
  }
  // Неотслеживаемый файл, который в .kit скрыл бы .gitignore, пропал бы из git status - незакоммиченная работа потерялась бы
  // из виду. Игнорируемый, который там не скрыт, станет виден git как неотслеживаемый (его покажет вывод).
  const ignored = checkIgnore(dir, moves.filter((m) => m.kind !== 'tracked' && !isKitLocal(m.dst)).map((m) => m.dst));
  const hidden = [];
  for (const m of moves) {
    if (m.kind === 'untracked' && ignored.has(m.dst)) hidden.push(m.src);
    if (m.kind === 'ignored' && !isKitLocal(m.dst) && !ignored.has(m.dst)) m.visible = true;
  }
  if (hidden.length) {
    obstacles.push(`после переноса git перестанет видеть неотслеживаемые ${brief(hidden)} - в ${KIT_DIR} их скрывает .gitignore: поправь его, `
      + `${KIT_DIR} должна быть видна git (кроме ${KIT_IGNORE.join(', ')})`);
  }

  const claude = isFile(abs(CLAUDE_MD)) || lsStage(dir, [CLAUDE_MD]).length ? fileState(dir, CLAUDE_MD, (t) => editParams(t, version)) : null;
  const gi = fileState(dir, GITIGNORE, editGitignore);
  if (!gi.exists && !gi.tracked) {
    gi.create = true;
    gi.workEdit = editGitignore('');
  }

  // git status после переезда - тот же, что сейчас, по новым путям: кроме неотслеживаемых, которые станут игнорируемыми
  // (снимки, входящие, отметка /kit:sync) или уйдут в коммит (.kit/.htaccess); .claude/CLAUDE.md и .gitignore изменены
  // после коммита, только если их рабочая копия отличается от новой версии в HEAD.
  const before = statusMap(dir);
  const expected = new Map();
  const both = [claude, gi].filter((st) => st && st.tracked);
  for (const [rel, xy] of before) {
    const np = mapPath(rel) || rel;
    if (xy === '??' && (isKitLocal(np) || np === info.htaccessRel)) continue;
    if (both.some((st) => st.rel === np)) continue;
    expected.set(np, xy);
  }
  for (const m of moves) if (m.visible) expected.set(m.dst, '??');
  for (const st of both) {
    if (!st.exists) expected.set(st.rel, ' D');
    else if (lf(st.workEdit.text) !== lf(st.headEdit.text)) expected.set(st.rel, ' M');
  }

  return { moves, obstacles, paramsOld, htaccessCreate, stageHtaccess, claude, gi, expected };
}

// Строки «откуда → куда»; больше LIST_MAX - по папкам первого уровня внутри .claude/docs и .claude/scripts.
function moveLines(moves) {
  const tag = (m) => (m.kind === 'untracked' ? ' (не в git)' : m.kind === 'ignored' ? ' (игнорируется git)' : '');
  const one = (m) => `  ${m.src} → ${m.dst}${tag(m)}`;
  if (moves.length <= LIST_MAX) return moves.map(one);
  const groups = new Map();
  for (const m of moves) {
    const base = [OLD_DOCS, OLD_SCRIPTS].find((b) => m.src.startsWith(b));
    const rest = base ? m.src.slice(base.length) : '';
    const g = rest.includes('/') ? base + rest.split('/')[0] + '/' : m.src;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(m);
  }
  const out = [];
  for (const [g, list] of groups) {
    if (list.length === 1) {
      out.push(one(list[0]));
      continue;
    }
    const n = (kind) => list.filter((m) => m.kind === kind).length;
    const extra = [n('untracked') ? `не в git: ${n('untracked')}` : '', n('ignored') ? `игнорируются git: ${n('ignored')}` : ''].filter(Boolean);
    out.push(`  ${g} → ${mapPath(g)} (файлов: ${list.length}${extra.length ? ', ' + extra.join(', ') : ''})`);
  }
  return out;
}

function describe(s, info) {
  const n = (kind) => s.moves.filter((m) => m.kind === kind).length;
  const out = [`kit-migrate: переезд на kit 4.0 - файлов: ${s.moves.length} (в git: ${n('tracked')}, не в git: ${n('untracked')}, `
    + `игнорируются git: ${n('ignored')})`];
  if (s.moves.length || s.htaccessCreate || s.stageHtaccess) out.push('Откуда → куда:');
  if (s.htaccessCreate) out.push(`  ${info.htaccessRel} - из шаблона htaccess-deny, первым, раньше документов`);
  else if (s.stageHtaccess) out.push(`  ${info.htaccessRel} - уже есть, войдёт в коммит`);
  out.push(...moveLines(s.moves));
  const inbox = s.moves.find((m) => m.merge);
  if (inbox) out.push(`  входящие: ${inbox.src} и ${inbox.dst} склеиваются в ${inbox.dst}, старые строки первыми`);
  if (s.claude) {
    const changes = (s.claude.exists ? s.claude.workEdit : s.claude.headEdit).changes;
    if (changes.length) out.push(`${CLAUDE_MD}: ${changes.join('; ')}`);
  }
  if (s.gi.create) out.push(`${GITIGNORE}: нет - будет создан со строками ${KIT_IGNORE.join(', ')}`);
  else {
    const e = s.gi.exists ? s.gi.workEdit : s.gi.headEdit;
    const what = [e.removed.length ? 'убрать ' + e.removed.join(', ') : '', e.added.length ? 'дописать ' + e.added.join(', ') : ''].filter(Boolean);
    if (what.length) out.push(`${GITIGNORE}: ${what.join('; ')}`);
  }
  const dsts = new Set(s.moves.map((m) => m.dst));
  const visible = new Set(s.moves.filter((m) => m.visible).map((m) => m.dst));
  const mine = [...s.expected].filter(([p]) => dsts.has(p) || p === CLAUDE_MD || p === GITIGNORE);
  if (mine.length) {
    out.push('Останется незакоммиченным (по новым путям):', ...cap(mine.map(([p, xy]) => `  ${label(xy)}: ${p}`
      + (visible.has(p) ? ' (был игнорируемым - станет виден git)' : '')
      + ((p === CLAUDE_MD || p === GITIGNORE) && xy === ' M' ? ' (прочие правки, кроме параметров kit)' : ''))));
  } else {
    out.push('Незакоммиченной работы в документах kit нет.');
  }
  const other = s.expected.size - mine.length;
  if (other) out.push(`Прочие незакоммиченные изменения (${other}) переезд не трогает.`);
  return out;
}

// ---------- Переезд ----------

// Файлы на диске: отслеживаемые, неотслеживаемые и игнорируемые; входящие склеиваются. Сбой - перенесённое возвращается.
// → { ok } | { ok: false, at, err, left - что вернуть не вышло }.
function moveFiles(dir, s) {
  const abs = (rel) => path.join(dir, rel);
  const undo = [];
  for (const m of s.moves) {
    if (!m.exists) continue; // отслеживаемый, удалён в рабочей копии - переезжает только запись индекса
    try {
      if (m.merge) {
        const oldText = fs.readFileSync(abs(m.src), 'utf8');
        const newText = fs.readFileSync(abs(m.dst), 'utf8');
        fs.writeFileSync(abs(m.dst), (oldText && !oldText.endsWith('\n') ? oldText + '\n' : oldText) + newText);
        undo.push({ what: m.dst, fn: () => fs.writeFileSync(abs(m.dst), newText) });
        fs.rmSync(abs(m.src));
        undo.push({ what: m.src, fn: () => fs.writeFileSync(abs(m.src), oldText) });
        continue;
      }
      fs.mkdirSync(path.dirname(abs(m.dst)), { recursive: true });
      renameRetry(abs(m.src), abs(m.dst));
      undo.push({
        what: `${m.dst} → ${m.src}`,
        fn: () => {
          fs.mkdirSync(path.dirname(abs(m.src)), { recursive: true });
          renameRetry(abs(m.dst), abs(m.src));
        },
      });
    } catch (e) {
      const left = [];
      for (const u of undo.reverse()) {
        try {
          u.fn();
        } catch (e2) {
          left.push(u.what);
        }
      }
      return { ok: false, at: m.src, err: e.code || e.message, left };
    }
  }
  return { ok: true };
}

function execute(dir, info, s, id, before, lines) {
  const abs = (rel) => path.join(dir, rel);
  const done = { htaccess: false, moved: false, merged: false, params: false, index: false };
  const report = () => {
    const did = [
      done.htaccess ? `${info.htaccessRel} создан из шаблона` : '',
      done.moved ? 'файлы перенесены (список «откуда → куда» выше)' + (done.merged ? `, входящие склеены в ${info.inboxRel}` : '') : '',
      done.params ? `параметры в рабочих копиях ${CLAUDE_MD} и ${GITIGNORE} поправлены (изменения - выше)` : '',
      done.index ? 'в индексе - переименования и правки параметров' : '',
    ].filter(Boolean);
    if (!did.length) return ['kit-migrate: ничего не изменено'];
    const back = [
      done.index ? '  - git reset -q - индекс снова как HEAD (до переезда подготовленных изменений в нём не было, рабочая копия не меняется);' : '',
      done.moved ? `  - файлы - обратно по списку «откуда → куда» (из ${KIT_DIR} в .claude)` + (done.merged ? `; ${info.inboxRel} можно оставить - kit 4.0 читает входящие там` : '') + ';' : '',
      done.params ? `  - строки параметров в ${CLAUDE_MD} и ${GITIGNORE} - как были (их изменения перечислены выше)`
        + (s.gi.create ? `; ${GITIGNORE} создан переездом - удалить` : '') + ';' : '',
      done.htaccess ? `  - ${info.htaccessRel} можно оставить: он только закрывает папку на сервере.` : '',
    ].filter(Boolean);
    return [`kit-migrate: коммита нет; уже сделано: ${did.join('; ')}.`, 'kit-migrate: как вернуть всё как было:', ...back];
  };
  const fail = (code, ...msg) => ({ code, lines: [...lines, ...msg.filter(Boolean), ...report()] });

  // 1) .kit/.htaccess - раньше документов: при автозаливке PhpStorm папка закрывается на сервере до того, как туда приедут файлы.
  if (s.htaccessCreate) {
    try {
      fs.mkdirSync(abs(KIT_DIR), { recursive: true });
      fs.writeFileSync(abs(info.htaccessRel), fs.readFileSync(DENY), { flag: 'wx' });
      done.htaccess = true;
    } catch (e) {
      return fail(3, `kit-migrate: не создан ${info.htaccessRel}: ${e.code || e.message}`);
    }
  }

  // 2)-4) Файлы на диске.
  const mv = moveFiles(dir, s);
  if (!mv.ok) {
    if (mv.left.length) {
      done.moved = true;
      return fail(3, `kit-migrate: перенос остановился на ${mv.at} (${mv.err}); вернуть на место не вышло: ${brief(mv.left)}`);
    }
    const busy = ['EPERM', 'EBUSY', 'EACCES'].includes(mv.err) ? 'файл занят другой программой - закрой её' : 'устрани причину';
    return fail(3, `kit-migrate: перенос остановился на ${mv.at} (${mv.err}) - перенесённое возвращено на место, git не тронут; `
      + `${busy} и повтори --go`);
  }
  done.moved = s.moves.some((m) => m.exists);
  done.merged = s.moves.some((m) => m.merge);

  // 5) Параметры: рабочие копии, затем индекс одной командой - переименования отслеживаемых (запись индекса с тем же
  // содержимым из HEAD), .kit/.htaccess и версии .claude/CLAUDE.md и .gitignore из HEAD с теми же правками.
  try {
    for (const st of [s.claude, s.gi]) {
      if (st && (st.workChanged || st.create)) {
        fs.writeFileSync(abs(st.rel), st.workEdit.text);
        done.params = true;
      }
    }
    const entries = [];
    for (const m of s.moves) {
      if (m.kind !== 'tracked') continue;
      entries.push(`0 ${'0'.repeat(m.sha.length)}\t${m.src}`, `${m.mode} ${m.sha}\t${m.dst}`);
    }
    if (s.stageHtaccess) entries.push(`100644 ${hashBlob(dir, fs.readFileSync(abs(info.htaccessRel)))}\t${info.htaccessRel}`);
    for (const st of [s.claude, s.gi]) {
      if (st && st.headChanged) entries.push(`${st.mode} ${hashBlob(dir, Buffer.from(st.headEdit.text, 'utf8'))}\t${st.rel}`);
      if (st && st.create) entries.push(`100644 ${hashBlob(dir, Buffer.from(st.workEdit.text, 'utf8'))}\t${st.rel}`);
    }
    const r = gitLocked(dir, ['update-index', '-z', '--index-info'], entries.map((e) => e + '\0').join(''));
    if (r.code !== 0) throw new Error('git update-index: ' + r.out);
    done.index = true;
  } catch (e) {
    return fail(3, `kit-migrate: сбой при подготовке коммита - ${e.message}`);
  }

  // 6) Пустые старые папки.
  const notes = [];
  for (const d of [OLD_DOCS, OLD_SCRIPTS]) {
    if (!pruneEmpty(abs(d.slice(0, -1)))) notes.push(`kit-migrate: ${d} не пуста - осталось то, чего не было при обзоре; посмотри, что там`);
  }

  // 7) Секреты и запрещённые пути - в том, что уйдёт в коммит (как kit-commit.js: secret-scan.js --cached). Переименования -
  // переименованиями (diff.renames), иначе всё содержимое переехавших файлов считалось бы добавленным.
  const env = { ...process.env };
  const n = Number(env.GIT_CONFIG_COUNT) || 0;
  Object.assign(env, { GIT_CONFIG_COUNT: String(n + 1), [`GIT_CONFIG_KEY_${n}`]: 'diff.renames', [`GIT_CONFIG_VALUE_${n}`]: 'true' });
  const sc = spawnSync(process.execPath, [SCAN, '--cached'], { cwd: dir, encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  const scanOut = ((sc.stdout || '') + (sc.stderr || '')).trim() || String(sc.error || '');
  if (sc.status === 1) {
    return fail(2, scanOut, ...notes, 'kit-migrate: стоп - secret-scan нашёл секреты или запрещённые пути (выше); индекс оставлен как есть');
  }
  if (sc.status !== 0) return fail(3, scanOut, ...notes, 'kit-migrate: secret-scan.js --cached не отработал');

  // 8) Коммит только индекса - без путей: незакоммиченные правки рабочей копии в него не попадают.
  const message = `${id}: переезд на kit 4.0 - документы kit в ${KIT_DIR}/\n`;
  const headNow = () => git(dir, ['rev-parse', '--verify', '-q', 'HEAD']).stdout.trim();
  const c = gitLocked(dir, ['commit', '-q', '--cleanup=whitespace', '-F', '-'], message, () => headNow() === before);
  if (c.code !== 0 && headNow() === before) return fail(3, c.out, ...notes, 'kit-migrate: git commit не прошёл');

  // 9) Самопроверка.
  const after = headNow();
  let check;
  try {
    check = selfCheck(dir, info, s, before, message);
  } catch (e) {
    check = { problems: ['самопроверка не отработала: ' + e.message], renames: 0 };
  }
  const hashes = [`kit-migrate: коммит переезда ${after}`, `kit-migrate: коммит до переезда ${before} (база для ssh-deploy.js --docs --go --base)`];
  const stat = git(dir, ['show', '-M', '--shortstat', '--format=%h %s', 'HEAD']).out.split('\n').filter((l) => l.trim());
  if (check.problems.length) {
    return {
      code: 3,
      lines: [...lines, ...(c.code !== 0 ? [c.out] : []), ...notes, ...stat,
        'kit-migrate: коммит создан, но самопроверка нашла расхождение:', ...check.problems.map((p) => '  - ' + p),
        'kit-migrate: историю не чинить (никаких reset и amend) - показать расхождение пользователю', ...hashes],
    };
  }
  const extra = [...(s.claude && s.claude.headChanged ? ['M ' + CLAUDE_MD] : []), ...(s.gi.headChanged ? ['M ' + GITIGNORE] : []),
    ...(s.gi.create ? ['A ' + GITIGNORE] : []), ...(s.stageHtaccess ? ['A ' + info.htaccessRel] : [])];
  return {
    code: 0,
    lines: [...lines, ...notes, ...stat,
      `kit-migrate: перенесено и проверено - в коммите переименования (${check.renames})${extra.length ? ', ' + extra.join(', ') : ''}; `
      + 'незакоммиченное осталось незакоммиченным, по новым путям', ...hashes],
  };
}

// В коммите только переименования (содержимое без изменений), разрешённые M и A; git status - ожидаемый (s.expected).
function selfCheck(dir, info, s, before, message) {
  const problems = [];
  const parents = gitOk(dir, ['rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(/\s+/).slice(1);
  if (parents.join(' ') !== before) problems.push(`новых коммитов не один: родитель ${parents.join(' ') || 'нет'}, до переезда HEAD был ${before}`);
  const raw = gitOk(dir, ['cat-file', 'commit', 'HEAD']);
  if (raw.slice(raw.indexOf('\n\n') + 2) !== message) problems.push('сообщение в коммите отличается от поданного');

  const tracked = s.moves.filter((m) => m.kind === 'tracked');
  const srcs = new Set(tracked.map((m) => m.src));
  const dsts = new Set(tracked.map((m) => m.dst));
  const allowM = new Set([s.claude, s.gi].filter((st) => st && st.headChanged).map((st) => st.rel));
  const allowA = new Set([...(s.gi.create ? [GITIGNORE] : []), ...(s.stageHtaccess ? [info.htaccessRel] : [])]);
  const seenSrc = new Set();
  const seen = new Set();
  const odd = [];
  const toks = gitOk(dir, ['diff-tree', '-r', '-M', '-z', '--name-status', before, 'HEAD']).split('\0');
  for (let i = 0; i < toks.length && toks[i];) {
    const st = toks[i];
    if (/^[RC]/.test(st)) {
      const [a, b] = [toks[i + 1], toks[i + 2]];
      i += 3;
      // Одинаковые файлы (пустые, копии) git может связать крест-накрест - важно, что оба пути из переезда и содержимое то же.
      if (st === 'R100' && srcs.has(a) && dsts.has(b)) seenSrc.add(a);
      else odd.push(`${st} ${a} → ${b}`);
    } else {
      const p = toks[i + 1];
      i += 2;
      if ((st === 'M' && allowM.has(p)) || (st === 'A' && allowA.has(p))) seen.add(p);
      else odd.push(`${st} ${p}`);
    }
  }
  if (odd.length) problems.push('в коммите сверх переименований и параметров: ' + brief(odd));
  const missed = [...srcs].filter((p) => !seenSrc.has(p));
  if (missed.length) problems.push('в коммите не переименованы: ' + brief(missed));
  for (const p of [...allowM, ...allowA]) if (!seen.has(p)) problems.push(`в коммите нет ${p}`);

  const after = statusMap(dir);
  const diffs = [];
  for (const [p, xy] of s.expected) {
    if (after.get(p) !== xy) diffs.push(`${p}: ждали «${label(xy)}», в git status - ${after.has(p) ? '«' + label(after.get(p)) + '»' : 'нет'}`);
  }
  for (const [p, xy] of after) if (!s.expected.has(p)) diffs.push(`${p}: в git status «${label(xy)}», до переезда этого не было`);
  if (diffs.length) problems.push('git status не тот, что до переезда (с новыми путями):\n    ' + cap(diffs).join('\n    '));
  return { problems, renames: seenSrc.size };
}

// → { code, lines } (см. коды в начале файла); ничего не печатает.
function migrate(dir, { go = false, id = '' } = {}) {
  const stop = (code, ...msg) => ({ code, lines: msg.filter(Boolean) });
  const info = kitInfo(dir);
  if (!info.isKit && !isFile(path.join(dir, OLD_DOCS, 'progress.md'))) {
    return stop(2, `kit-migrate: не kit-проект - нет раздела «Параметры для агентов» в ${CLAUDE_MD} и нет журнала`);
  }
  const top = git(dir, ['rev-parse', '--show-toplevel']);
  if (top.code !== 0) return stop(2, top.out, 'kit-migrate: нет git - папка не в репозитории git');
  if (!samePath(top.stdout.trim(), dir)) return stop(2, `kit-migrate: запусти из корня репозитория (${top.stdout.trim()}), а не из ${dir}`);
  const before = git(dir, ['rev-parse', '--verify', '-q', 'HEAD']).stdout.trim();
  if (!before) return stop(2, 'kit-migrate: в репозитории нет коммитов - переезд переименовывает файлы из HEAD');

  let s;
  try {
    s = survey(dir, info, kitVersion());
  } catch (e) {
    return stop(2, `kit-migrate: обзор не удался, ничего не изменено - ${e.message}`);
  }
  if (!s.moves.length && !s.paramsOld) {
    return stop(0, `kit-migrate: нечего переносить - документов и служебных файлов kit в .claude нет, «Журнал» и «План выкладки» не в ${OLD_DOCS}`);
  }
  const lines = describe(s, info);
  if (s.obstacles.length) {
    return stop(2, ...lines, 'Препятствия:', ...s.obstacles.map((o) => '  - ' + o),
      'kit-migrate: переезд сейчас невозможен, ничего не изменено - сначала убери препятствия');
  }
  if (!go) return stop(1, ...lines, 'kit-migrate: --check - ничего не изменено; переезд: node kit-migrate.js --go --id <ID шага>');
  try {
    return execute(dir, info, s, id, before, lines);
  } catch (e) {
    return stop(3, ...lines, `kit-migrate: сбой посреди переезда - ${e.message}; что сделано, видно по git status и git log -1`);
  }
}

function parseArgs(argv) {
  let go = false;
  let check = false;
  let id = '';
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') check = true;
    else if (a === '--go') go = true;
    else if (a === '--id') {
      const v = argv[i + 1] || '';
      if (!v || v.startsWith('-') || /[\r\n]/.test(v)) return { error: '--id: нужен ID шага, например --id 12.1' };
      id = v;
      i++;
    } else {
      return { error: `неизвестный аргумент ${a}. ${USAGE}` };
    }
  }
  if (go === check) return { error: USAGE };
  if (go && !id) return { error: '--go: нужен --id <ID шага> - он идёт в сообщение коммита переезда' };
  return { go, id };
}

function main(argv) {
  const a = parseArgs(argv);
  if (a.error) {
    console.log('kit-migrate: ' + a.error);
    return 4;
  }
  const r = migrate(process.cwd(), a);
  console.log(r.lines.join('\n'));
  return r.code;
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.log('kit-migrate: ' + e.message);
    process.exitCode = 3;
  }
}

module.exports = { mapPath, rewriteParams, rewriteGitignore, migrate, parseArgs };
