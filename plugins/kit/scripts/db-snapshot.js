#!/usr/bin/env node
'use strict';
// Снимок структуры и настроек базы сайта на 1С-Битрикс в git (с 4.2.0, этап 54; /kit:db, шаг, который менял базу, /kit:sync).
// node db-snapshot.js [--out <папка>] [--commit] [--timeout сек]
// Запускает skills/server/scripts/db-snapshot.php через remote-php.js (SSH сервера окружения, на сервере только чтение), берёт
// JSON между метками, отсеивает шум, маскирует секреты, раскладывает по файлам (один JSON на сущность, ключи по алфавиту) и
// сравнивает с прежним снимком: изменённые файлы заменяет, исчезнувшие удаляет. Раздел, упавший на сервере (errors), своих
// файлов не теряет. Без --out - папка .kit/db проекта, с --out - заданная папка (проект не трогается).
// --commit - изменения коммитятся через kit-commit.js без вопроса (сервер - источник, как в синхронизации), только .kit/db;
// заголовок «БД прода: снимок - …» («БД дева» при «Окружение: дев») - не заголовок синхронизации (ENTRY_RE в lib/prod.js).
// Вывод: сводка, затем «Изменены файлы:» и по пути в кавычках на строку (или «нет»).
// Коды: 0 - снято (изменений может не быть); 1 - PHP завершился с ошибкой; 2 - не «Режим: bitrix», нет SSH или коммит не
// сделан; 3 - нет подключения, обрыв, вышло время; 4 - аргументы, PHP вернул не JSON, ошибка записи.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { readParams } = require('./lib/params');
const { KIT_DIR, serverEnv } = require('./lib/project');
const { serverSsh } = require('./lib/ssh');
const { writeFilesAtomic } = require('./lib/atomic');
const { secretFindings } = require('./secret-scan');

const USAGE = 'Использование: node db-snapshot.js [--out <папка>] [--commit] [--timeout сек]';
const REMOTE_PHP = path.join(__dirname, 'remote-php.js');
const KIT_COMMIT = path.join(__dirname, 'kit-commit.js');
const PHP_FILE = path.join(__dirname, '..', 'skills', 'server', 'scripts', 'db-snapshot.php');
const DB_REL = KIT_DIR + '/db';
const DEFAULT_TIMEOUT = 250;
const MARK_BEGIN = 'KIT-DB-JSON-BEGIN';
const MARK_END = 'KIT-DB-JSON-END';
const VERSION = 1;
// Строк сводки подробно; остальное - одной строкой «… и ещё N».
const DETAIL_MAX = 40;

// Поля, которые меняются сами (время, счётчики, служебное) - удаляются на любой глубине.
const NOISE_KEYS = new Set(['TIMESTAMP_X', 'LAST_EXEC', 'NEXT_EXEC', 'DATE_CHECK', 'RUNNING', 'RETRY_COUNT', 'ELEMENT_CNT', 'TMP_ID']);
// Настройки модулей «модуль:имя», которые меняются сами (кроме имён с «~») - пополняется по контрольным прогонам; без учёта
// регистра, «*:имя» - в любом модуле. 54.3: проверка и установка обновлений, бэкап по расписанию, Marketplace, смайлы,
// актуализация модуля безопасности, пакет статистики решений Аспро.
const NOISY_OPTIONS = new Set([
  'main:update_system_check', 'main:update_system_check_time', 'main:update_system_update', 'main:update_system_update_time',
  'main:last_backup_start_time', 'main:last_backup_end_time', 'main:last_files_count',
  'main:mp_modules_date', 'main:last_mp_modules_result', 'main:smile_last_update',
  'main_sec:sec_actualize_vendor_notifications', 'main_sec:wwall_actualize_rules',
  '*:gs_last_packet',
]);
const noisyOption = (module, name) => {
  const n = String(name).toLowerCase();
  return NOISY_OPTIONS.has(String(module).toLowerCase() + ':' + n) || NOISY_OPTIONS.has('*:' + n);
};
// Имя настройки похоже на секрет - значение «***»; плюс явный список «модуль:имя». С 54.3 (живой прогон): окончания
// «_sk», «_sid» (security: redirect_sid - секрет подписи редиректов, ключ решения GS_SK) и main: crc_code (данные лицензии).
const SECRET_NAME_RE = /pass|secret|token|key|api|private|salt|hash|sign|cert|auth|_sk$|_sid$/i;
const SECRET_OPTIONS = new Set(['main:server_uniq_id', 'main:crc_code']);
const MASK = '***';
// Раздел из errors → префикс его файлов (не удаляются как исчезнувшие). Неизвестный раздел - '' (не удаляется ничего).
const SECTION_PREFIX = {
  sites: 'sites.json', iblockTypes: 'iblock/', iblocks: 'iblock/', hlblocks: 'hlblock/', userFields: 'userfields/',
  options: 'options/', mail: 'mail/', agents: 'agents.json', groups: 'groups.json', sale: 'sale/',
};
// Устойчивый ключ сортировки строк массива.
const SORT_KEYS = ['CODE', 'FIELD_NAME', 'XML_ID', 'EVENT_NAME', 'NAME'];

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const slash = (p) => String(p).replace(/\\/g, '/');

function parseArgs(argv) {
  const o = { out: null, commit: false, timeout: DEFAULT_TIMEOUT };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--commit') o.commit = true;
    else if (a === '--out' || a === '--timeout') {
      if (i + 1 >= argv.length) throw new Error('нет значения у ' + a);
      const v = argv[++i];
      if (a === '--out') o.out = v;
      else if (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 3600) o.timeout = Number(v);
      else throw new Error('--timeout: секунды, от 1 до 3600');
    } else throw new Error((a.startsWith('--') ? 'неизвестный флаг ' : 'лишний аргумент ') + a);
  }
  if (o.out && o.commit) throw new Error('--out и --commit вместе не используются: --commit коммитит только .kit/db проекта');
  return o;
}

// Текст между метками → объект; нет меток или JSON битый - null.
function extractJson(stdout) {
  const m = new RegExp(MARK_BEGIN + '\\r?\\n([\\s\\S]*?)\\r?\\n' + MARK_END).exec(String(stdout));
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch (e) {
    return null;
  }
}

// Строка, в которой secret-scan находит секрет (как её увидит --cached в kit-commit.js: строка JSON «"ключ": "значение"»).
function secretValue(key, value, extra) {
  return typeof value === 'string' && value !== '' && value !== MASK &&
    secretFindings('"' + key + '": ' + JSON.stringify(value), null, 'snapshot.json', extra).length > 0;
}

function sortKey(row) {
  for (const k of SORT_KEYS) if (row[k] !== undefined && row[k] !== null) return String(row[k]);
  return '';
}

function cmpRows(a, b) {
  const ka = sortKey(a);
  const kb = sortKey(b);
  if (ka !== kb) return ka < kb ? -1 : 1;
  const ia = Number(a.ID);
  const ib = Number(b.ID);
  if (Number.isFinite(ia) && Number.isFinite(ib) && ia !== ib) return ia - ib;
  const ja = JSON.stringify(a);
  const jb = JSON.stringify(b);
  return ja < jb ? -1 : ja > jb ? 1 : 0;
}

// Ключи по алфавиту, шум убран, массивы объектов - по устойчивому ключу, строки с секретом - «***».
function canon(x, extra, key = '') {
  if (Array.isArray(x)) {
    const arr = x.map((v) => canon(v, extra, key));
    if (arr.length && arr.every(isObj)) arr.sort(cmpRows);
    return arr;
  }
  if (isObj(x)) {
    const o = {};
    for (const k of Object.keys(x).sort()) if (!NOISE_KEYS.has(k)) o[k] = canon(x[k], extra, k);
    return o;
  }
  return secretValue(key, x, extra) ? MASK : x;
}

const text = (x) => JSON.stringify(x, null, 2) + '\n';

// Имя файла: символы кроме [A-Za-z0-9._-] - «_»; пусто, «.» или имя устройства Windows - с ID.
const sanitize = (s) => String(s === undefined || s === null ? '' : s).replace(/[^A-Za-z0-9._-]/g, '_');
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
// items - [{ name, id }] одной папки → имена без .json; совпавшие без учёта регистра - все с «-id-<ID>».
function fileNames(items) {
  const base = items.map(({ name, id }) => {
    const s = sanitize(name);
    if (/^\.*$/.test(s)) return 'id-' + sanitize(id);
    return RESERVED.test(s) ? s + '-id-' + sanitize(id) : s;
  });
  const count = new Map();
  for (const b of base) count.set(b.toLowerCase(), (count.get(b.toLowerCase()) || 0) + 1);
  return base.map((b, i) => (count.get(b.toLowerCase()) > 1 ? b + '-id-' + sanitize(items[i].id) : b));
}

// Группы { ключ: [строки] } → файлы папки dir: имя - по ключу (совпадения - с номером ключа по порядку).
function putGroups(files, dir, groups, make) {
  const keys = Object.keys(groups).sort();
  const names = fileNames(keys.map((k, i) => ({ name: k, id: String(i + 1) })));
  keys.forEach((k, i) => files.set(dir + names[i] + '.json', text(make(groups[k]))));
}

function groupBy(rows, key) {
  const g = {};
  for (const r of rows || []) {
    const k = r[key] === undefined || r[key] === null ? '' : String(r[key]);
    (g[k] = g[k] || []).push(r);
  }
  return g;
}

function optionValue(module, name, value, extra) {
  if (value === '' || value === null || value === undefined) return value;
  if (SECRET_NAME_RE.test(name) || SECRET_OPTIONS.has(module + ':' + name)) return MASK;
  return secretValue(name, typeof value === 'string' ? value : JSON.stringify(value), extra) ? MASK : value;
}

// Снимок → { files: Map(путь от папки снимка → текст), keep: [префиксы упавших разделов] }.
function layout(snap, { extra = [] } = {}) {
  const files = new Map();
  const put = (rel, x) => files.set(rel, text(canon(x, extra)));
  if (snap.sites !== undefined) put('sites.json', snap.sites);
  if (snap.iblockTypes !== undefined) put('iblock/types.json', snap.iblockTypes);
  const byType = groupBy(snap.iblocks, 'IBLOCK_TYPE_ID');
  const typeKeys = Object.keys(byType).sort();
  const typeDirs = fileNames(typeKeys.map((k, i) => ({ name: k, id: String(i + 1) })));
  typeKeys.forEach((t, ti) => {
    const list = byType[t];
    const names = fileNames(list.map((ib) => ({ name: ib.CODE, id: ib.ID })));
    list.forEach((ib, i) => put('iblock/' + typeDirs[ti] + '/' + names[i] + '.json', ib));
  });
  const hl = snap.hlblocks || [];
  const hlNames = fileNames(hl.map((h) => ({ name: h.NAME, id: h.ID })));
  hl.forEach((h, i) => put('hlblock/' + hlNames[i] + '.json', h));
  putGroups(files, 'userfields/', groupBy(snap.userFields, 'ENTITY_ID'), (rows) => canon(rows, extra));
  const modules = {};
  for (const o of snap.options || []) {
    const module = String(o.MODULE_ID);
    const name = String(o.NAME);
    if (name.startsWith('~') || noisyOption(module, name)) continue;
    const site = o.SITE_ID === undefined || o.SITE_ID === null ? '' : String(o.SITE_ID);
    const m = (modules[module] = modules[module] || {});
    (m[site] = m[site] || {})[name] = optionValue(module, name, o.VALUE, extra);
  }
  // Значения настроек уже замаскированы (optionValue); canon сортирует ключи, «***» не трогает.
  putGroups(files, 'options/', Object.fromEntries(Object.entries(modules).map(([k, v]) => [k, [v]])), ([v]) => canon(v, extra));
  const mail = snap.mail || {};
  const events = {};
  for (const [part, rows] of [['types', mail.types], ['messages', mail.messages]]) {
    for (const [ev, list] of Object.entries(groupBy(rows, 'EVENT_NAME'))) {
      (events[ev] = events[ev] || { types: [], messages: [] })[part] = list;
    }
  }
  putGroups(files, 'mail/', Object.fromEntries(Object.entries(events).map(([k, v]) => [k, [v]])), ([v]) => canon(v, extra));
  if (snap.agents !== undefined) put('agents.json', snap.agents);
  if (snap.groups !== undefined) put('groups.json', snap.groups);
  const sale = isObj(snap.sale) ? snap.sale : {};
  const saleKeys = Object.keys(sale).sort();
  const saleNames = fileNames(saleKeys.map((k, i) => ({ name: k, id: String(i + 1) })));
  saleKeys.forEach((k, i) => put('sale/' + saleNames[i] + '.json', sale[k]));
  const keep = Object.keys(isObj(snap.errors) ? snap.errors : {}).map((s) => {
    if (SECTION_PREFIX[s] !== undefined) return SECTION_PREFIX[s];
    const m = /^sale\.(.+)$/.exec(s);
    return m ? 'sale/' + sanitize(m[1]) + '.json' : '';
  });
  return { files, keep };
}

const under = (p, prefix) => prefix === '' || p === prefix || (prefix.endsWith('/') && p.startsWith(prefix));

function diffFiles(oldFiles, newFiles, keep) {
  const added = [];
  const changed = [];
  const removed = [];
  for (const [p, t] of newFiles) {
    if (!oldFiles.has(p)) added.push(p);
    else if (oldFiles.get(p) !== t) changed.push(p);
  }
  for (const p of oldFiles.keys()) {
    if (!newFiles.has(p) && !keep.some((k) => under(p, k))) removed.push(p);
  }
  return { added: added.sort(), changed: changed.sort(), removed: removed.sort() };
}

function label(p) {
  const fixed = { 'sites.json': 'сайты', 'agents.json': 'агенты', 'groups.json': 'группы пользователей', 'iblock/types.json': 'типы инфоблоков' };
  if (fixed[p]) return fixed[p];
  const m = /^(iblock|hlblock|userfields|options|mail|sale)\/(.+)\.json$/.exec(p);
  if (!m) return p;
  const kind = { iblock: 'инфоблок', hlblock: 'HL-блок', userfields: 'поля', options: 'настройки', mail: 'почта', sale: 'магазин' };
  return kind[m[1]] + ' ' + m[2];
}

function parseOr(t, fallback) {
  try {
    return JSON.parse(t);
  } catch (e) {
    return fallback;
  }
}

// Что добавилось и удалилось в списке строк (по коду, без кода - id-<ID>).
function plusMinus(before, after, key) {
  const ids = (rows) => new Set((Array.isArray(rows) ? rows : []).map((r) => (r && r[key] ? String(r[key]) : 'id-' + (r && r.ID))));
  const a = ids(before);
  const b = ids(after);
  return [...[...b].filter((x) => !a.has(x)).map((x) => '+' + x), ...[...a].filter((x) => !b.has(x)).map((x) => '-' + x)];
}

// Число изменённых значений настроек ({ сайт: { имя: значение } }), без самих значений.
function optionChanges(before, after) {
  let n = 0;
  for (const site of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    const x = (before || {})[site] || {};
    const y = (after || {})[site] || {};
    for (const name of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (JSON.stringify(x[name]) !== JSON.stringify(y[name])) n++;
    }
  }
  return n;
}

function changeLine(p, oldText, newText) {
  const a = parseOr(oldText, null);
  const b = parseOr(newText, null);
  let what = '';
  if (/^iblock\/.+\/.+\.json$/.test(p) && a && b) {
    const pm = plusMinus(a.PROPERTIES, b.PROPERTIES, 'CODE');
    if (pm.length) what = 'свойства ' + pm.join(', ');
  } else if (p.startsWith('userfields/') && a && b) {
    const pm = plusMinus(a, b, 'FIELD_NAME');
    if (pm.length) what = pm.join(', ');
  } else if (p.startsWith('options/') && a && b) {
    what = 'изменено значений: ' + optionChanges(a, b);
  }
  return label(p) + ': ' + (what || 'изменено');
}

// Сводка: первая строка - итог (идёт в заголовок коммита), затем подробности и упавшие разделы.
function summarize(d, oldFiles, newFiles, errors) {
  const total = d.added.length + d.changed.length + d.removed.length;
  const details = [
    ...d.added.map((p) => 'добавлено: ' + label(p)),
    ...d.changed.map((p) => changeLine(p, oldFiles.get(p), newFiles.get(p))),
    ...d.removed.map((p) => 'удалено: ' + label(p)),
  ];
  const errs = Object.entries(isObj(errors) ? errors : {}).map(([s, e]) => 'раздел ' + s + ' не снят (' + String(e) + ') - его прежние файлы оставлены');
  if (!total) return ['Снимок базы: без изменений', ...errs];
  const counts = [['добавлено', d.added], ['изменено', d.changed], ['удалено', d.removed]]
    .filter(([, l]) => l.length).map(([w, l]) => w + ' ' + l.length).join(', ');
  const first = total === 1 ? details[0] : 'файлов: ' + counts;
  const rest = total === 1 ? [] : details.length > DETAIL_MAX
    ? [...details.slice(0, DETAIL_MAX), '… и ещё ' + (details.length - DETAIL_MAX)] : details;
  return [first, ...rest, ...errs];
}

// Файлы *.json папки снимка → Map(путь с «/» → текст).
function readTree(root) {
  const out = new Map();
  const walk = (dir, rel) => {
    let list;
    try {
      list = fs.readdirSync(dir, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const e of list) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (e.isFile() && e.name.endsWith('.json')) out.set(r, fs.readFileSync(path.join(dir, e.name), 'utf8'));
    }
  };
  walk(root, '');
  return out;
}

// Удалить файл и опустевшие папки над ним до корня снимка.
function removeFile(root, rel) {
  fs.rmSync(path.join(root, rel), { force: true });
  for (let d = path.dirname(path.join(root, rel)); path.resolve(d) !== path.resolve(root); d = path.dirname(d)) {
    try {
      fs.rmdirSync(d);
    } catch (e) {
      break; // не пуста
    }
  }
}

const tail = (t, n = 30) => String(t || '').trimEnd().split(/\r?\n/).slice(-n).join('\n');

function main(argv) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    console.error('db-snapshot: ' + e.message + '\n' + USAGE);
    return 4;
  }
  const dir = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const params = readParams(dir);
  if (String(params.get('Режим', 'общий')).toLowerCase() !== 'bitrix') {
    console.error('db-snapshot: снимок базы - только для сайтов на 1С-Битрикс («Режим: bitrix»), здесь режим «' + params.get('Режим', 'общий') + '»');
    return 2;
  }
  const env = serverEnv(params);
  const sshKey = 'SSH ' + env;
  if (!serverSsh(params, env) && !params.get(sshKey)) {
    console.error('db-snapshot: параметр «' + sshKey + '» не задан - снимок базы только по SSH (справка: project-init/reference/ssh.md)');
    return 2;
  }
  const r = spawnSync(process.execPath, [REMOTE_PHP, '--env', env, '--bitrix', '--timeout', String(o.timeout), PHP_FILE], {
    cwd: dir, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024, windowsHide: true,
    env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  });
  if (r.error) {
    console.error('db-snapshot: не удалось запустить remote-php.js: ' + r.error.message);
    return 4;
  }
  if (r.status !== 0) {
    if (r.status === 1) process.stderr.write(tail(r.stdout) + '\n');
    console.error(tail(r.stderr));
    console.error('db-snapshot: снимок не снят (remote-php.js, код ' + r.status + ')');
    return [1, 2, 3, 4].includes(r.status) ? r.status : 1;
  }
  const snap = extractJson(r.stdout);
  if (!snap || !isObj(snap) || snap.version !== VERSION) {
    console.error(tail(r.stdout, 10));
    console.error('db-snapshot: PHP вернул не снимок (нет меток ' + MARK_BEGIN + '/' + MARK_END + ', JSON битый или версия не ' + VERSION + ') - снимок не записан');
    return 4;
  }
  const { files, keep } = layout(snap, { extra: params.list ? params.list('Секреты') : [] });
  const root = o.out ? path.resolve(o.out) : path.join(dir, DB_REL);
  const oldFiles = readTree(root);
  const d = diffFiles(oldFiles, files, keep);
  const summary = summarize(d, oldFiles, files, snap.errors);
  const touched = [...d.added, ...d.changed, ...d.removed].sort();
  const shown = (rel) => (o.out ? slash(path.join(root, rel)) : DB_REL + '/' + rel);
  try {
    // Сначала удаление: на Windows «Catalog.json» и «catalog.json» - один файл, запись после удаления его не потеряет.
    for (const rel of d.removed) removeFile(root, rel);
    const entries = [...d.added, ...d.changed].map((rel) => ({ file: path.join(root, rel), text: files.get(rel), label: rel }));
    if (entries.length) writeFilesAtomic(entries, { mkdir: true });
  } catch (e) {
    console.log(summary.join('\n'));
    console.error('db-snapshot: ошибка записи снимка: ' + e.message + ' - повтори снимок');
    return 4;
  }
  console.log([...summary, 'Изменены файлы:', ...(touched.length ? touched.map((rel) => '"' + shown(rel) + '"') : ['нет'])].join('\n'));
  if (!o.commit || !touched.length) return 0;
  const title = (env === 'дев' ? 'БД дева' : 'БД прода') + ': снимок - ' + summary[0];
  const body = summary.slice(1);
  const msg = title + '\n' + (body.length ? '\n' + body.join('\n') + '\n' : '');
  const remote = params.get('Удалённый репозиторий', '');
  // Папка целиком, а не сотни путей: первый снимок упёрся бы в предел командной строки Windows.
  const c = spawnSync(process.execPath, [KIT_COMMIT, ...(remote ? ['--push', remote] : []), '--', DB_REL], {
    cwd: dir, input: msg, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true,
    env: { ...process.env, GIT_LITERAL_PATHSPECS: '1' },
  });
  const ctext = ((c.stdout || '') + (c.stderr || '')).trimEnd();
  if (c.status === 0 || c.status === 4) {
    const h = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: dir, encoding: 'utf8' });
    console.log('Коммит снимка: ' + String(h.stdout || '').trim());
    if (c.status === 4) console.log('коммит снимка не отправлен: ' + ((/kit-commit: не отправлено — (.+)$/m.exec(ctext) || [])[1] || tail(ctext, 1)));
    return 0;
  }
  console.log(ctext);
  console.error('db-snapshot: коммит снимка не сделан (kit-commit.js, код ' + c.status + ') - файлы снимка записаны, в git их нет');
  return 2;
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (e) {
    console.error('db-snapshot: внутренняя ошибка: ' + (e && e.stack || e));
    process.exitCode = 4;
  }
}
module.exports = { extractJson, layout, diffFiles, summarize, canon, fileNames, parseArgs, MARK_BEGIN, MARK_END, NOISE_KEYS, NOISY_OPTIONS, SECRET_OPTIONS };
