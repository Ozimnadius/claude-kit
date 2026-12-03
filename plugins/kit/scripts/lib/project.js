'use strict';
// Общее для хуков и инструментов: вход хука, папка проекта, признаки kit-проекта, папка документов.
const fs = require('fs');
const path = require('path');
const { readParams } = require('./params');

// Папка kit (с 4.0.0): документы и служебные файлы kit лежат здесь, а не в защищённой папке .claude.
const KIT_DIR = '.kit';

// Журнал по умолчанию (с 4.0.0 - в .kit): старую раскладку (.claude/docs, docs/) находит oldFormat (lib/journal.js),
// переводит /kit:project-init.
const JOURNAL_DEFAULTS = [KIT_DIR + '/progress.md'];

function readStdinJson() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function resolveProjectDir(input) {
  return process.env.CLAUDE_PROJECT_DIR || (input && input.cwd) || process.cwd();
}

const slash = (p) => String(p).replace(/\\/g, '/').replace(/^\.\//, '');

// Параметр «Журнал»; не задан - .kit/progress.md.
function journalOf(params) {
  const fromParam = params.get('Журнал', '');
  return fromParam ? slash(fromParam) : JOURNAL_DEFAULTS[0];
}

// Kit-проект — есть раздел «Параметры для агентов» или файл журнала.
// Папка документов — папка журнала: там план выкладки по умолчанию, work/, archive/ и снимки visual/.
// Служебные файлы kit (проектные скрипты, входящие, отметка прода, .htaccess) - всегда в папке kit (KIT_DIR).
function kitInfo(dir) {
  const params = readParams(dir);
  const journalRel = journalOf(params);
  const journalPath = path.resolve(dir, journalRel);
  const hasJournal = fs.existsSync(journalPath);
  const docsRel = path.posix.dirname(journalRel);
  const inDocs = (name) => docsRel + '/' + name;
  const inKit = (name) => KIT_DIR + '/' + name;
  return {
    dir,
    params,
    journalRel,
    journalPath,
    hasJournal,
    docsRel,
    planRel: slash(params.get('План выкладки', '') || inDocs('deploy-prod.md')),
    visualRel: inDocs('visual'),
    kitRel: KIT_DIR,
    scriptsRel: inKit('scripts'),
    inboxRel: inKit('inbox.jsonl'),
    prodMarkRel: inKit('prod.json'),
    htaccessRel: inKit('.htaccess'),
    isKit: params.found || hasJournal,
  };
}

// Сервер проекта (с 2.17.0 проект ведёт один сервер — прод или дев): «Окружение: дев» — дев; «прод» и нет параметра — прод.
// По нему скрипты с --env выбирают сервер по умолчанию.
function serverEnv(params) {
  return /^дев$/i.test(String(params.get('Окружение', '')).trim()) ? 'дев' : 'прод';
}

// «Документы на сервере: да» (с 2.6.0): из .claude на сервер уезжают только эти имена — автозаливкой PhpStorm
// (phpstorm-exclude.js) и заливкой по SSH (ssh-deploy.js --docs, с 2.18.0). Снимки visual внутри docs — нет.
const DOCS_KEEP = ['docs', 'CLAUDE.md', '.htaccess'];

function docsOnServer(params) {
  return /^да$/i.test(String(params.get('Документы на сервере', '')).trim());
}

// Путь от корня проекта входит в документы на сервере: .claude/.htaccess, .claude/CLAUDE.md, .claude/docs/… без снимков
// visual. Регистр не важен (Windows).
function isDocOnServer(rel, info) {
  const p = slash(rel).toLowerCase();
  const visual = slash(info.visualRel).toLowerCase() + '/';
  return DOCS_KEEP.some((n) => {
    const k = '.claude/' + n.toLowerCase();
    return p === k || p.startsWith(k + '/');
  }) && !p.startsWith(visual);
}

// Подсказка к отказам стражей и остановкам kit-commit.js (с 3.4.3): в правилах старта на неё нет места (худший случай
// проекта Мэтта — у предела), а здесь она видна ровно тогда, когда ограничение сработало.
const KIT_LIMIT_HINT = 'Если это ограничение kit мешает задаче и штатного пути нет — не обходи его молча: опиши проблему пользователю '
  + 'и дай готовый промт для отдельной сессии в репозитории claude-kit.';

module.exports = { KIT_DIR, JOURNAL_DEFAULTS, readStdinJson, resolveProjectDir, kitInfo, serverEnv, DOCS_KEEP, docsOnServer, isDocOnServer, KIT_LIMIT_HINT };
