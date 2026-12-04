'use strict';
// Сборка обзора плагина kit из одного источника (текст — здесь, схемы — diagrams.js):
//   ../overview.html  страница с навигацией (открывать в браузере)
//   ../img/*.svg      схемы отдельными файлами — для Markdown
//   ../overview.md    Markdown для GitHub
// Запуск из корня репозитория: node .kit/work/overview/build/build.js [--artifact <файл>]
// --artifact — ещё и вариант страницы без <html>/<head> для публикации артефактом Claude.
const fs = require('fs');
const path = require('path');
const D = require('./diagrams');
const { warnings, LIGHT, DARK, DIAGRAM_CSS } = require('./svg');

const OUT = path.resolve(__dirname, '..');
const FIGS = {
  map: '01-karta', cycle: '02-cikl', hooks: '03-huki', stepDone: '04-step-done',
  serverChannel: '05-server', kitExec: '06-kit-exec', visual: '07-visual',
};
const diagrams = Object.fromEntries(Object.keys(FIGS).map((k) => [k, D[k]()]));

const dot = '<span class="dot" aria-label="читает"></span>';

const css = `
/* Схема-чертёж: светлый холодный лист, цвет — только у ролей (хук, команда, агент, пользователь). */
:root{${LIGHT};color-scheme:light;
  --f-display:'Unbounded','Golos Text',system-ui,sans-serif;
  --f-body:'Golos Text',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
  --f-mono:'JetBrains Mono',ui-monospace,'Cascadia Mono',Consolas,monospace}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${DARK};color-scheme:dark}}
:root[data-theme="dark"]{${DARK};color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--f-body);font-size:15.5px;line-height:1.62}
a{color:var(--skill-ink)}
a:focus-visible{outline:2px solid var(--skill);outline-offset:2px;border-radius:3px}
.page{max-width:1240px;margin:0 auto;padding-inline:20px;padding-block:44px 72px}
.hero{display:grid;gap:18px;padding-bottom:30px}
.eyebrow{font-family:var(--f-mono);font-size:12.5px;color:var(--muted);letter-spacing:.02em}
h1{font-family:var(--f-display);font-weight:600;font-size:clamp(30px,4.6vw,50px);line-height:1.08;letter-spacing:-.02em;margin:0;text-wrap:balance}
.lede{font-size:18px;line-height:1.55;max-width:66ch;margin:0}
.inv{display:flex;flex-wrap:wrap;gap:8px 26px;margin:4px 0 0;padding:0}
.inv div{display:flex;align-items:baseline;gap:8px}
.inv dt{font-family:var(--f-display);font-weight:600;font-size:22px;font-variant-numeric:tabular-nums}
.inv dd{margin:0;color:var(--muted);font-size:14px}
.legend{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:13.5px;color:var(--muted);margin:0;padding:0;list-style:none}
.legend li{display:flex;align-items:center;gap:8px}
.sw{width:22px;height:14px;border-radius:4px;border:1.5px solid;flex:none}
.sw.hook{background:var(--hook-bg);border-color:var(--hook)}
.sw.skill{background:var(--skill-bg);border-color:var(--skill)}
.sw.agent{background:var(--agent-bg);border-color:var(--agent)}
.sw.user{background:var(--user-bg);border-color:var(--user)}
.sw.ext{background:transparent;border-color:var(--muted);border-style:dashed}
.sw.core{background:var(--surface);border-color:var(--ink);border-width:2px}
.gate{border:1px solid var(--rule-strong);background:var(--surface);border-radius:10px;padding:14px 18px;max-width:80ch}
.gate b{font-weight:650}
.layout{display:grid;grid-template-columns:190px minmax(0,1fr);gap:44px;align-items:start}
.toc{position:sticky;top:calc(env(safe-area-inset-top,0px) + 20px);font-size:14px}
.toc p{font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:var(--muted);font-weight:600;margin:0 0 8px}
.toc ol{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.toc a{display:block;padding:4px 8px;margin-left:-8px;border-radius:6px;color:var(--ink);text-decoration:none}
.toc a:hover{background:var(--surface)}
main{min-width:0}
section{padding-block:34px;border-top:1px solid var(--rule)}
section:first-child{border-top:0;padding-top:0}
h2{font-family:var(--f-display);font-weight:600;font-size:23px;line-height:1.25;letter-spacing:-.01em;margin:0 0 12px;text-wrap:balance}
h2 .cmd{font-family:var(--f-mono);font-weight:600;font-size:.78em;color:var(--skill-ink);letter-spacing:0;white-space:nowrap}
h3{font-size:17px;font-weight:650;margin:30px 0 8px;text-wrap:balance}
p{margin:0 0 12px;max-width:74ch}
ul,ol{margin:0 0 12px;padding-left:22px;max-width:78ch}
li{margin-bottom:6px}
li::marker{color:var(--muted)}
code{font-family:var(--f-mono);font-size:.85em;background:var(--code-bg);padding:.08em .36em;border-radius:4px;overflow-wrap:anywhere}
pre{font-family:var(--f-mono);font-size:12.5px;line-height:1.55;background:var(--code-bg);border-radius:8px;padding:14px 16px;overflow-x:auto;margin:10px 0 16px;max-width:86ch}
figure{margin:18px 0 20px;background:var(--surface);border:1px solid var(--rule);border-radius:10px;padding:14px 14px 12px}
.fig-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch}
figcaption{color:var(--muted);font-size:13.5px;line-height:1.5;margin-top:10px;max-width:84ch}
.tbl{overflow-x:auto;margin:12px 0 18px;border:1px solid var(--rule);border-radius:10px;background:var(--surface)}
table{border-collapse:collapse;width:100%;font-size:14px;line-height:1.45}
th,td{text-align:left;vertical-align:top;padding:9px 12px;border-bottom:1px solid var(--rule)}
tr:last-child td{border-bottom:0}
th{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);font-weight:600;background:var(--bg)}
td:first-child{font-weight:500}
.mx{font-size:13.5px}
.mx th,.mx td{text-align:center;padding:8px 4px;white-space:nowrap}
.mx th:first-child,.mx td:first-child{text-align:left;padding-left:12px}
.mx th{font-family:var(--f-mono);text-transform:none;letter-spacing:0;font-size:10.5px}
.mx td.all{text-align:left;color:var(--muted);font-weight:400;white-space:normal}
.dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--skill)}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:8px 32px}
.cols > div{min-width:0}
.rule-box{border:1.5px solid var(--user);background:var(--user-bg);border-radius:10px;padding:12px 16px;margin:14px 0 6px;max-width:84ch}
.rule-box strong{color:var(--user)}
.chain{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0 16px;padding:0;list-style:none;max-width:none}
.chain li{margin:0;display:flex;align-items:center;gap:8px}
.chain li + li::before{content:"→";color:var(--muted)}
.chain span{border:1px solid var(--rule-strong);background:var(--surface);border-radius:6px;padding:5px 10px;font-size:14px}
.chain span.u{border-color:var(--user);background:var(--user-bg)}
.steps{counter-reset:s;list-style:none;padding:0;max-width:84ch}
.steps > li{counter-increment:s;position:relative;padding-left:40px;margin-bottom:12px}
.steps > li::before{content:counter(s);position:absolute;left:0;top:1px;width:26px;height:26px;border-radius:50%;border:1.5px solid var(--skill);color:var(--skill-ink);font-size:12.5px;font-weight:650;display:grid;place-items:center;font-variant-numeric:tabular-nums}
.tag{display:inline-block;font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;border-radius:4px;padding:1px 6px;margin-right:6px;vertical-align:1px}
.tag.u{color:var(--user);background:var(--user-bg)}
footer{border-top:1px solid var(--rule);margin-top:20px;padding-top:18px;color:var(--muted);font-size:13px}
@media (max-width:900px){
  .layout{grid-template-columns:minmax(0,1fr);gap:8px}
  .toc{position:static;border:1px solid var(--rule);border-radius:10px;background:var(--surface);padding:12px 14px}
  .toc ol{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
}
@media (max-width:520px){ body{font-size:15px} .lede{font-size:16.5px} h2{font-size:20px} }
.dg{display:block;width:100%;min-width:820px;height:auto;font-family:var(--f-body);font-size:13px;color:var(--ink)}
${DIAGRAM_CSS}
html{scroll-behavior:smooth}
@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}}
`;

const toc = [
  ['karta', 'Карта'], ['cikl', 'Цикл работы'], ['chat-etapa', 'Чат этапа'], ['huki', 'Хуки'], ['step-done', '/kit:step-done'], ['zhurnal', 'Журнал и планы'],
  ['server', '/kit:server'], ['sync', '/kit:sync'], ['db', '/kit:db'], ['visual', '/kit:visual'], ['report', '/kit:report'], ['udalennyj', 'Удалённый репозиторий'], ['project-init', '/kit:project-init'], ['matt', '/kit:matt'],
  ['parametry', 'Параметры'], ['grabli', 'Грабли и защита'], ['vypusk', 'Выпуск и обновление'],
];

const lede = 'Плагин Claude Code, который ведёт проект по шагам: журнал с решениями и проверками, один коммит на проверенный шаг, выкладка, работа на сервере, снимки «до/после» и отчёт заказчику. Внутри — общий каркас для любых проектов и модуль для сайтов на 1С-Битрикс.';
const gate = '<b>Главное условие.</b> Плагин включается только в kit-проекте — там, где в <code>.claude/CLAUDE.md</code> есть раздел «Параметры для агентов» или лежит журнал <code>.kit/progress.md</code>. В остальных папках хуки молчат. Проект старого формата (журнал в <code>.claude/docs</code> или <code>docs/</code>, одним файлом, старые значения параметров) хук находит при старте и предлагает <code>/kit:project-init</code> - переезд на формат kit 4.0. Ошибка внутри хука сессию не ломает: любой сбой — тихий выход с кодом 0.';
const footer = 'Собрано по исходникам <code>plugins/kit</code> версии 4.2.0 (скиллы, хуки и скрипты), 4 декабря 2026. Пересборка страницы, схем и Markdown: <code>node .kit/work/overview/build/build.js</code> из корня репозитория.';

// Основной текст. fig(ключ, подпись) — схема: на странице — встроенный SVG, в Markdown — картинка из img/.
const main = (fig) => `
<section id="karta">
  <h2>Карта</h2>
  <p>Команды Claude вызывает сам, когда подходит ситуация, или по вашей команде <code>/kit:…</code>. Хуки не вызывает никто: Claude Code запускает их на событиях сессии. Вся тяжёлая логика — в node-скриптах, чтобы поведение было одинаковым и проверялось тестами, а не зависело от того, как модель поймёт текст скилла.</p>
  ${fig('map', 'Каждая команда — своя колонка: какие скрипты она запускает и что в итоге меняется. Параметры проекта читает не только Claude: хуки и скрипты берут их сами (таблица «Параметры» ниже).')}
</section>

<section id="cikl">
  <h2>Цикл работы</h2>
  ${fig('cycle', 'Петля в центре — обычный рабочий день: шаг, проверка, закрытие шага, следующий. Справа — команды, которые подключаются по ситуации. Выкладка вручную возвращается в журнал: что залито, пишется через /kit:step-done блоком DEPLOY; при автозаливке PhpStorm строк «Залито» нет, при «Claude по SSH» заливает сам /kit:step-done.')}
  <div class="cols">
    <div>
      <ul>
        <li><b>Один шаг за раз.</b> Следующий начинается только после проверки предыдущего. ID шага — <code>N.M</code>, исправления после ревью — <code>N.Mа</code>, <code>N.Mб</code> отдельными коммитами, без amend.</li>
        <li><b>Автозаливка.</b> При «Выкладка: PhpStorm Always» любое сохранение сразу уезжает на сервер. Поэтому черновики живут во временной папке сессии, PHP проверяется там же, а в проект попадает одной правкой. Удаление локального файла сервер не трогает — такие файлы записываются в «Удалить с сервера».</li>
      </ul>
    </div>
    <div>
      <ul>
        <li><b>Проверка на сервере.</b> Код пишет Claude. Если у окружения задан адрес сервера, после записи он сам проверяет результат — страницу на десктопной и мобильной ширине одним пакетным вызовом браузера (с 3.0.0: по замерам браузер — четверть всех ходов модели).</li>
        <li><b>Worktree.</b> Сессия в <code>.claude/worktrees/…</code> при автозаливке: правки не попадут на сервер, пока их не сольют, так что сразу проверять на сервере бессмысленно. В проекте Мэтта (с 3.3.0) в worktree не работают вовсе: Claude просит открыть сессию в основной папке.</li>
        <li><b>Git — не ваша забота.</b> Команды git пользователю не выдаются, коммит делает только скрипт <code>kit-commit.js</code> из <code>/kit:step-done</code>.</li>
      </ul>
    </div>
  </div>
</section>

<section id="chat-etapa">
  <h2>Главный чат и чат этапа</h2>
  <p>С 4.0.0. В обычном kit-проекте этап проходит отдельный чат: у него свежий контекст, своя строка в боковой панели приложения Claude и своя история, и в него можно вернуться для правок. Правило задаёт сам kit - две строки хука SessionStart (<code>orchestratorRules</code> в <code>session-start.js</code>), глобальные правила пользователя его не отменяют. Подробности и шаблон задания - справка <code>skills/step-done/reference/stage-chat.md</code>: её главный чат читает, когда запускает этап. Схема стала возможной, когда документы kit переехали в <code>.kit</code>: в <code>.claude</code> чату, запущенному из другого чата, приложение править не даёт.</p>
  <ol class="chain">
    <li><span class="u">задача обсуждена, спек и план согласованы</span></li>
    <li><span>шаг N.1 закрывает главный чат</span></li>
    <li><span class="u">модель и уровень рассуждений чата этапа</span></li>
    <li><span><code>start_session</code>: та же папка, без worktree, задание «Чат этапа kit: …»</span></li>
    <li><span>шаги этапа с /kit:step-done в чате этапа, закрытие этапа</span></li>
    <li><span>приёмка по журналу и коммитам</span></li>
  </ol>
  <div class="cols">
    <div>
      <ul>
        <li><b>Главный чат - оркестратор.</b> Обсуждает задачу, пишет и согласует спек и план, спрашивает модель и уровень рассуждений (AskUserQuestion, рекомендуемое первым; выше своих не поставить) и запускает чат этапа: <code>use_worktree</code> false, режим разрешений не передаётся - наследуется, <code>wake_when_done</code> true. Шаги этапа сам не делает; пока чат этапа работает, в проекте ничего не пишет, просьбы по этапу передаёт туда (<code>SendMessage</code>). Этап закрыт - проверяет «Сейчас» журнала, коммиты этапа по ID и строку сверки; следующий этап - только после согласия пользователя.</li>
      </ul>
    </div>
    <div>
      <ul>
        <li><b>Чат этапа - исполнитель.</b> Роль узнаёт по метке в первой строке задания. Проходит шаги плана с <code>/kit:step-done</code> и проверками пользователя, других чатов не запускает, закрывает этап (<code>reference/stage-close.md</code>) и отчитывается: шаги ✅ с тем, как проверен каждый, отложенное и непроверенное отдельно. Правку <code>.claude/CLAUDE.md</code> приложение ему не даст - передаёт её пользователю для главного чата.</li>
        <li><b>Где не действует.</b> Проект Мэтта - своя схема (общая сессия и исполнитель на тикет, <code>/kit:matt</code>). Нет инструмента запуска чатов (Claude в терминале) - этапы идут в том же чате. Переезд на 4.0 - только в главном чате.</li>
      </ul>
    </div>
  </div>
</section>

<section id="huki">
  <h2>Хуки</h2>
  <p>Это часть плагина, которая работает без участия Claude. Все хуки сначала проверяют, kit-проект ли это, и только потом что-то делают.</p>
  ${fig('hooks', 'SessionStart готовит сессию, PreToolUse может отказать команде оболочки ещё до запуска, PostToolUse проверяет только что записанный PHP и записывает ваши ответы на вопросы во входящие. Отказ и ошибка приходят Claude как обычный ответ инструмента — он переписывает команду или чинит код.')}
  <h3>Что SessionStart кладёт в контекст</h3>
  <p>Хук срабатывает при старте, <code>resume</code>, <code>/clear</code>, после сжатия контекста и в ответвлённой сессии (<code>fork</code>, с 3.3.0) — поэтому Claude не теряет текущий шаг даже в длинной сессии. Так начинается сессия в этом репозитории (сокращено):</p>
<pre>[kit] Проект ведётся по журналу .kit/progress.md.

## Сейчас (из .kit/progress.md)
- Этап: 36 — облегчение kit: закрытие шага скриптами, один формат, без двойного учёта (начат 2026-10-16); последний шаг 36.7 — …
- Следующий шаг: 36.8 — выпуск 3.0.0
- Блокеры и открытые вопросы: …

## Правила процесса (плагин kit)
- Один шаг за раз: следующий — только после проверки предыдущего.
- После проверенного шага — /kit:step-done (kit-step.js → kit-journal.js → kit-commit.js, один коммит на шаг).
- Документы проекта — в .kit/: планы, спеки, чек-листы, материалы — в work/, готовое — в archive/ …
- Главный чат - оркестратор (правило kit, глобальные правила его не отменяют): обсуди задачу, согласуй спеку и план этапа …
- Задание начинается с «Чат этапа kit:» - ты чат этапа: проходи шаги плана с /kit:step-done …
- Superpowers по правилам kit: спеки и планы — в .kit/work/ …
- Журнал по частям: решения — .kit/journal/decisions.md, баги — …/bugs.md, …
…</pre>
  <p>Шесть правил процесса добавляются всегда, остальное — по параметрам проекта:</p>
  <div class="tbl"><table>
    <thead><tr><th>Условие</th><th>Что добавляется</th></tr></thead>
    <tbody>
      <tr><td>всегда</td><td>раздел «Сейчас» из журнала (до 4000 знаков) и шесть правил: шаг за разом, вопросы через AskUserQuestion, /kit:step-done, git только через /kit:step-done (kit-commit.js), LF, грабли cd / sed / Git Bash</td></tr>
      <tr><td>Выкладка: PhpStorm Always</td><td>любое сохранение уходит на сервер окружения (прод или дев) — черновики только во временной папке</td></tr>
      <tr><td>Выкладка: Claude по SSH</td><td>правки локально до /kit:step-done; заливка после просмотра, проверка на сервере, коммит; предупреждение, если в PhpStorm включена автозаливка</td></tr>
      <tr><td>адрес сервера окружения («Прод» или «Дев», с 3.0.0)</td><td>после записи — проверка на сервере, десктоп и мобильная ширина, одним пакетным вызовом браузера (<code>browser_batch</code>); при «Claude по SSH» — после заливки в /kit:step-done</td></tr>
      <tr><td>автозаливка + сессия в worktree, кроме проекта Мэтта с плагином</td><td>правки не уедут на сервер до слияния — не проверять сразу</td></tr>
      <tr><td>проект Мэтта с плагином + сессия в worktree (с 3.3.0; в приложении путь worktree — из <code>cwd</code> входа хука)</td><td>при любой выкладке: так не работаем — попросить пользователя открыть сессию в основной папке, <code>/kit:step-done</code> и коммиты там не делать</td></tr>
      <tr><td>всегда (с 3.0.0)</td><td>коммит — после просмотра: панель изменений и ответ «Коммитить»</td></tr>
      <tr><td>старый формат (с 3.0.0; с 4.0.0 - и журнал в <code>.claude/docs</code>)</td><td>журнал не в <code>.kit</code>, одним файлом, без «Как проверено», старая таблица решений, «дев+прод» или «вручную; дев — PhpStorm Always» — предложить /kit:project-init: переезд на формат kit 4.0; до переезда kit шаги не закрывает</td></tr>
      <tr><td>нет «Параметров для агентов»</td><td>предложить /kit:project-init</td></tr>
      <tr><td>всегда</td><td>где лежат документы (<code>work/</code>, <code>archive/</code>, реестр)</td></tr>
      <tr><td>kit-проект, кроме проекта Мэтта (с 4.0.0)</td><td>правило оркестратора, две строки: главный чат согласует спек и план, запускает чат этапа (порядок и шаблон задания - <code>skills/step-done/reference/stage-chat.md</code> установленного плагина) и шаги этапа сам не делает; задание с меткой «Чат этапа kit:» - это чат этапа: шаги с /kit:step-done, других чатов не запускает; нет инструмента запуска чатов - этапы в том же чате</td></tr>
      <tr><td>всегда, кроме проекта Мэтта с плагином (с 2.8.0)</td><td>superpowers по правилам kit: спеки и планы — в <code>work/</code> по шаблону <code>spec.md</code>, в плане — чек-лист задач (с 2.13.0), сам superpowers не коммитит, задача плана = шаг kit</td></tr>
      <tr><td>журнал по частям (с 2.13.0)</td><td>где лежат части: решения, баги, справочник, закрытые этапы — искать и там</td></tr>
      <tr><td>автозаливка, кроме проекта Мэтта с плагином (с 2.8.0)</td><td>superpowers — без отдельных веток и worktree</td></tr>
      <tr><td>«Система Мэтта: да» и плагин Мэтта на проекте (с 3.3.0)</td><td>правил superpowers и строки «автозаливка — без веток» нет; вместо них — правила Мэтта: указатель на <code>/kit:matt</code>, навыки «только по команде» — не инструментом Skill, а файлом (<code>matt-skill.js &lt;имя&gt;</code>), трекер — локальные файлы по справке <code>reference/tracker.md</code>, места файлов, без веток и worktree, мелкая задача в этапе Мэтта — шаг <code>N.0а</code>, <code>N.0б</code>… (номера без буквы заняты тикетами), шаг закрывает только общая сессия (исполнитель тикета <code>/kit:step-done</code> не вызывает), без пользователя — без <code>git push</code> и <code>--push</code> до разбора, даже если хук велит отправить, TDD — только где есть тесты; если установлена не 1.3.1 (правила kit проверены на ней) и есть папка <code>&lt;docs&gt;/work/*/issues/</code> — ещё строка сверить правила с навыком</td></tr>
      <tr><td>проект Мэтта с плагином и «Выкладка: PhpStorm Always» (с 3.3.0)</td><td>без веток и worktree; рабочую копию старыми версиями не переписывать (<code>bisect</code>, <code>stash</code>, переход на другой коммит или ветку, <code>reset --hard</code>, <code>rebase</code>) — бисекция в копии: <code>git clone</code> во временную папку, команды — <code>git -C &lt;копия&gt;</code>; при окружении не «дев» ещё — прототип <code>prototype</code> только HTML-файлом в <code>work/&lt;тема&gt;/</code>, без вариантов на страницах сайта, и без пользователя не работать</td></tr>
      <tr><td>«Система Мэтта: да», но плагина на проекте нет (с 3.3.0)</td><td>правила superpowers остаются, добавляется напоминание Claude и пользователю: запустить <code>/kit:project-init</code> (включение плагинов на проект лежит в <code>.claude/settings.json</code>, а он не в git)</td></tr>
    </tbody>
  </table></div>
  <p>Второй скрипт SessionStart, <code>phpstorm-exclude.js</code>, дописывает в <code>.idea/deployment.xml</code> исключения <code>.idea</code>, <code>.git</code>, <code>.claude</code>, <code>.kit</code> (с 4.0.0), простые пути из «Не выкладывать» и служебные папки superpowers (<code>.superpowers</code>, <code>.worktrees</code>, <code>docs/superpowers</code>, с 2.8.0) — каждому серверу, сопоставленному с корнем проекта. Он только добавляет и ничего не удаляет; из worktree работает с основной папкой проекта. Исключение — параметр «Документы на сервере: да» (с 2.6.0): тогда хук убирает исключения <code>.claude</code> и <code>.kit</code> целиком и исключает поимённо всё в <code>.claude</code>, кроме <code>CLAUDE.md</code> и <code>.htaccess</code>, и служебное <code>.kit</code> (<code>scripts</code>, <code>visual</code>, <code>inbox.jsonl</code>, <code>prod.json</code>, <code>db</code>); нет <code>.claude/.htaccess</code> или <code>.kit/.htaccess</code> - создаёт. Документы уезжают на сервер автозаливкой, обе папки закрыты из веба. В режиме «Claude по SSH» (с 2.18.0) хук держит <code>.claude</code> и <code>.kit</code> исключёнными: документы туда же заливает <code>/kit:step-done</code> скриптом <code>ssh-deploy.js --docs</code> (оба <code>.htaccess</code> - первыми; после переезда на 4.0 он же удаляет на сервере старые копии <code>.claude/docs</code>).</p>
  <p>Третий скрипт SessionStart, <code>remote-check.js</code> (с 2.5.0), работает, только если задан параметр «Удалённый репозиторий». Он делает <code>git fetch</code> не дольше 8 секунд и без окон входа и сравнивает ветку с удалённой: новые коммиты там — Claude до любой правки выполняет <code>git pull --ff-only</code>; неотправленные здесь — отправляет; разошлись — останавливается и спрашивает. Нет сети или входа — строка «не удалось проверить», работа идёт дальше.</p>
  <h3>Страж команд и php -l</h3>
  <ul>
    <li><code>guard-bash.js</code> разбирает команду как оболочка: вырезает heredoc, here-string и комментарии, делит на команды по <code>;</code>, <code>&amp;&amp;</code>, <code>|</code>. <code>cd</code> в Bash разрешён только внутри подоболочки <code>( cd … &amp;&amp; … )</code>; в PowerShell <code>cd</code> и <code>Set-Location</code> запрещены везде — скобки там не помогают. Например, при подготовке этого обзора страж остановил команду Claude с <code>cd</code>, и её пришлось переписать через подоболочку. В проекте Мэтта (с 3.3.0) отказывает ещё в трёх случаях. Коммит в обход <code>/kit:step-done</code> — <code>git commit</code>, <code>merge</code> локальной ветки, <code>revert</code>, <code>cherry-pick</code>, <code>am</code> (коммит делает только <code>kit-commit.js</code> — исполнитель не коммитит, тикет принимает общая сессия); слияние удалённой ветки (<code>origin/…</code>, <code>@{u}</code>, <code>FETCH_HEAD</code>) по потоку kit «ветка разошлась — с согласия» проходит, как и его завершение после конфликта, пока есть <code>MERGE_HEAD</code>. Создание веток и worktree (<code>checkout -b</code>, <code>switch -c</code>, <code>branch &lt;имя&gt;</code>, <code>stash branch</code>, <code>worktree add</code>) — при любой выкладке: шаг коммитится в текущую ветку основной папки. При «Выкладка: PhpStorm Always» — ещё перезапись рабочей копии старыми версиями: <code>bisect</code>, <code>stash</code>, <code>checkout</code> и <code>switch</code> на другой коммит или ветку, <code>reset --hard</code>, <code>restore --source</code>, <code>rebase</code>, <code>pull --rebase</code> — файлы с диска уезжают на сервер; <code>checkout -- &lt;пути&gt;</code> и <code>checkout HEAD -- &lt;путь&gt;</code> проходят. Проходит и перезапись копии вне проекта — так страж советует бисекцию: <code>git clone</code> во временную папку, затем <code>git -C &lt;копия&gt; bisect …</code> или <code>( cd &lt;копия&gt; &amp;&amp; git … )</code>. Цель вызова страж собирает из папки сессии, <code>cd</code> в подоболочке, <code>-C</code>, <code>--git-dir</code> и <code>--work-tree</code>: вне проекта должны лежать и репозиторий, и рабочая копия; путь с переменной не разобрать — проверка остаётся. Коммит и ветки в копии не проходят: папка вне проекта может оказаться worktree этого же репозитория.</li>
    <li><code>guard-matt.js</code> (с 3.3.0) — PreToolUse на <code>Write</code>, <code>Edit</code>, <code>MultiEdit</code>, <code>NotebookEdit</code>, <code>Agent</code>, <code>Task</code>, <code>EnterWorktree</code> и <code>start_session</code>, только в проекте с «Система Мэтта: да». Запись в корень проекта (на сайте это корень сайта) файлов навыков Мэтта — <code>GLOSSARY.md</code>, <code>GLOSSARY-MAP.md</code>, <code>CONTEXT.md</code>, <code>CONTEXT-MAP.md</code>, <code>MISSION.md</code>, <code>RESOURCES.md</code>, <code>to-questionnaire-*.md</code>, <code>docs/adr/</code>, <code>docs/agents/</code>, <code>.scratch/</code>, уроки <code>lessons/*.html</code> (остальное в <code>lessons/</code> — раздел сайта, проходит), <code>learning-records/</code>, <code>.out-of-scope/</code> — отказ с подсказкой: глоссарий и ADR — в папке документов, карта, спек и тикеты — в <code>work/&lt;тема&gt;/</code>, прочее — в <code>work/</code>. Сессия в worktree приложения проверяется по корню и основной папки, и самого worktree. Уход в отдельный worktree — <code>EnterWorktree</code>, субагент с <code>isolation: worktree</code>, подчинённая сессия с <code>use_worktree</code> — отказ при любой выкладке (исполнители работают в основной папке); облачная копия (<code>isolation: remote</code>) — только при «PhpStorm Always»: правки из копии не дойдут до сервера.</li>
    <li><code>php-lint.js</code> берёт <code>php.exe</code> из параметра «PHP» — только абсолютный путь к существующему файлу, иначе молчит. Скрипты для сервера (<code>.kit/scripts/</code>, библиотека <code>/kit:server</code>) пишутся без <code>&lt;?php</code>: хук проверяет их через временную копию с этой приставкой и сдвигает номера строк обратно.</li>
    <li><code>decision-inbox.js</code> (с 2.9.0) — PostToolUse на <code>AskUserQuestion</code>: каждый ответ пользователя (вопрос, варианты с описаниями, выбор или свой текст) дописывается в локальный <code>.kit/inbox.jsonl</code> — не в git и не на сервер. <code>kit-step.js</code> выдаёт их готовыми строками решений («почему» — описание выбранного варианта, «что отвергли» — другие), <code>/kit:step-done</code> отбрасывает процедурные, <code>kit-commit.js --inbox</code> после проверенного коммита убирает разобранное — решения переживают сжатие контекста.</li>
  </ul>
</section>

<section id="step-done">
  <h2>Закрытие шага <span class="cmd">/kit:step-done</span></h2>
  <p>Claude вызывает команду сам, как только результат шага проверен. С 3.0.0 закрытие шага — три скрипта: <code>kit-step.js</code> готовит шаг одной командой (файлы шага, ваши ответы на вопросы — готовыми строками решений, режим выкладки), <code>kit-journal.js</code> пишет журнал по блокам, <code>kit-commit.js</code> делает один коммит, проверяет его, убирает разобранные входящие и отправляет. Раньше журнал вёл агент-модель: по замерам он один занимал больше минуты и 59 тысяч токенов на закрытие, а всё закрытие — медиану 5 минут и 16 ходов модели. Текст скилла — короткое ядро (14 КБ вместо 36 КБ); ветки лежат в справках <code>reference/ssh.md</code> (порядок «Claude по SSH»), <code>stage-close.md</code> (сверка и архив) и <code>push.md</code> (коммит не отправился), и Claude читает их, только когда на них указывает вывод подготовки или код скрипта.</p>
  <p>Журнал отвечает и на «как проверено», и на «почему так решили»: SUMMARY — что сделано, CHECK — как проверено (отдельная колонка в таблице этапа и тело коммита); решения пишутся с обоснованием и отвергнутыми вариантами (<code>№ | Дата | Шаг | Решение | Почему | Что отвергли | Кто</code>). «Почему» для ваших ответов — описание выбранного варианта, «что отвергли» — другие варианты: отдельно Claude не переспрашивает. Значимые решения агента Claude показывает отдельным списком — можно возразить. <code>kit-journal.js</code> работает по принципу «всё или ничего»: неверные блоки — код 4, старый формат или нет нужного раздела — код 2, и ни один файл не тронут; повтор с теми же блоками ничего не удваивает.</p>
  <p>Закрытие этапа (новый STAGE, другой номер этапа в NEXT или NEXT «—») начинается со сверки: Claude сравнивает задуманное — требования спека и задачи плана этапа из <code>work/</code>, а без них шаги этапа — со сделанным и показывает таблицу «пункт → шаги → итог». Расхождения — одним вопросом: в «Баги на потом», на следующий этап или «не делаем» с причиной в «Решениях»; итог — строка «Сверка …» под таблицей этапа. Раздел этапа переезжает в <code>journal/stages/</code> после ответа «Коммитить», прямо перед коммитом: до этого шаг ещё можно поправить по комментариям. Коммит — одна команда Bash: сообщение уходит скрипту через heredoc <code>&lt;&lt;'KIT_MSG'</code> и попадает в git как есть, без перепечатки и подстановок.</p>
  ${fig('stepDone', 'Время идёт сверху вниз. Сплошная стрелка — вызов, пунктир — ответ. kit-step.js и kit-journal.js возвращают Claude готовое: файлы и строки решений, «Сейчас» и список изменённых файлов. secret-scan проверяет дважды: пути до git add (чтобы запрещённый файл даже не попал в индекс) и добавленные строки после; код 1 — стоп без коммита, индекс остаётся как есть. После проверенного коммита kit-commit.js убирает разобранные входящие и, если задан удалённый репозиторий, отправляет коммит; в первый раз — только после проверки всей истории на секреты.')}
  <div class="cols">
    <div>
      <h3>Если что-то не так</h3>
      <ul>
        <li><b>Просмотр перед коммитом</b> — всегда (с 3.0.0 параметра «Коммит» нет): Claude открывает панель незакоммиченных изменений приложения Claude (в терминале — статистику в чате) и ждёт «Коммитить». Вопрос по строке — клик по ней в панели, комментарий, Ctrl+Enter; правки по комментариям — часть шага. «Не коммитить пока» — шаг ждёт.</li>
        <li>Старый формат проекта — <code>kit-step.js</code> и <code>kit-journal.js</code> отвечают кодом 2 и сообщением о переезде: сначала <code>/kit:project-init</code>.</li>
        <li>Найден секрет или запрещённый путь — стоп до коммита; значения в выводе замаскированы.</li>
        <li>Код скрипта коммита 2 или 3 — Claude сообщает, что показали команды, и останавливается. Никаких <code>reset</code>, <code>amend</code>, <code>rebase</code>, и сам в обход скрипта не коммитит.</li>
        <li>Код 4 — коммит сделан и проверен, но не отправлен: причина одной строкой (нет сети или входа, на удалённом чужие коммиты, секреты в истории), что делать — <code>reference/push.md</code>.</li>
      </ul>
    </div>
    <div>
      <h3>Особенности</h3>
      <ul>
        <li><b>Отправка</b> (с 2.5.0; с 3.0.0 — <code>kit-commit.js --push</code>) — после проверки коммита, если задан «Удалённый репозиторий»: <code>git push -u &lt;имя&gt; HEAD</code> не дольше 90 секунд — меньше предела команды Bash. <code>--force</code>, <code>pull</code> и <code>rebase</code> — никогда без согласия.</li>
        <li>Хешей коммитов в журнале нет (с 3.0.0): коммит шага находится по ID в заголовке (<code>36.3: …</code>) — и для заливки по SSH, и для отчёта.</li>
        <li>Подпись <code>Co-Authored-By</code> основной агент берёт из своих инструкций и пишет в сообщение дословно — не устаревает при смене модели.</li>
        <li>Сообщение коммита — heredoc с кавычками: Bash ничего не подставляет, <code>$arResult</code> и обратные кавычки доходят как есть; скрипт сверяет сообщение коммита с поданным побайтно и проверяет, что путей шага больше нет в <code>git status</code>.</li>
        <li><code>core.quotepath=false</code> во всех командах git: иначе кириллические пути приходят escape-последовательностями и <code>git add</code> их не находит.</li>
        <li>Конец этапа: документы <code>work/…</code> «в работе, этап N» предлагаются в <code>archive/</code>. Перенос — обычным <code>Move-Item</code>, в коммит идут оба пути, и git видит переименование; галочку последнего шага <code>kit-journal.js</code> ставит уже в архивном плане.</li>
        <li>Скрипт коммита не делает <code>pull</code>, <code>reset</code>, <code>checkout</code>, <code>stash</code>, <code>rebase</code>, <code>git add .</code> и второй коммит; <code>push</code> — только с <code>--push</code> и после проверки коммита.</li>
      </ul>
    </div>
  </div>
</section>

<section id="zhurnal">
  <h2>Журнал, решения и планы</h2>
  <p>Журнал отвечает на три вопроса: что делали, как проверили и почему так решили. С 2.13.0 он разложен по частям: в главном файле — только текущее, остальное рядом.</p>
<pre>.kit/                  с 4.0.0; раньше - .claude/docs/
  progress.md          «Сейчас», оглавление «Этапы», «Документы», «Прод: не забыть», текущий этап
  journal/
    decisions.md       «Решения»: № · дата · шаг · решение · почему · что отвергли · кто
    bugs.md            «Баги на потом»
    reference.md       «Справочник», «Материалы заказчика», «Отчёт заказчику: …»
    stages/stage-NN.md закрытые этапы: шаги, «Как проверено», строка «Сверка …»
  work/                текущие планы и спеки, archive/ — готовое
  deploy-prod.md       план выкладки
  scripts/             проектные скрипты /kit:server, visual/pages.json
  db/                  снимок базы /kit:db (с 4.2.0) - в git, на сервер не уезжает
  .htaccess            Require all denied
  visual/  inbox.jsonl  prod.json   снимки, входящие, отметка /kit:sync - только локально
.claude/               CLAUDE.md (правила и параметры), .htaccess, settings*.json, skills/, worktrees/</pre>
  <p>Почему <code>.kit</code>, а не <code>.claude/docs</code> (с 4.0.0): <code>.claude</code> - защищённая папка приложения Claude. С 02.12.2026 чат, запущенный из другого чата в той же папке, в режиме обхода разрешений получает отказ на любую правку в ней (Edit и Write), а в <code>.kit</code> пишет свободно - так чат этапа проходит этап без отказов. Kit во время работы в <code>.claude</code> ничего не пишет; файлов <code>CLAUDE.md</code>, <code>CLAUDE.local.md</code>, <code>AGENTS.md</code> в <code>.kit</code> не бывает - защита проверяет эти имена в любой папке. Пути служебных файлов скрипты берут от одной константы <code>KIT_DIR</code> (<code>lib/project.js</code>). Старый проект переезжает скриптом <code>kit-migrate.js</code> из <code>/kit:project-init</code> (раздел «Подготовка проекта»).</p>
  <div class="cols">
    <div>
      <ul>
        <li><b>«Сейчас» — снимок, не история.</b> <code>kit-journal.js</code> переписывает пункты целиком: текущий этап и последний шаг, следующий шаг, блокеры — текстом блока BLOCKERS. Хук SessionStart показывает раздел в начале каждой сессии.</li>
        <li><b>Решения.</b> Ваши ответы на вопросы Claude хук складывает во входящие; <code>kit-step.js</code> превращает их в строки решений, <code>/kit:step-done</code> процедурное («закрывать?») отбрасывает. Значимые решения агента — туда же, со списком «можно возразить».</li>
        <li><b>Закрытие этапа.</b> Сверка «задумано ↔ сделано» с планом или таблицей этапа, расхождения — одним вопросом; затем <code>journal-split.js --stage N</code> переносит этап в <code>journal/stages/</code> строка в строку.</li>
      </ul>
    </div>
    <div>
      <ul>
        <li><b>Чек-лист в плане.</b> В начале плана этапа — строка на задачу <code>- [ ] N.M — …</code>; закрывая шаг, <code>kit-journal.js</code> ставит <code>[x]</code>. Подробные шаги внутри задач — без чекбоксов.</li>
        <li><b>Один формат</b> (с 3.0.0). Журнал по частям, столбец «Как проверено», таблица решений с «Почему». Старый журнал переводит <code>/kit:project-init</code> одним запуском (<code>journal-split.js --migrate</code> — с проверкой, что ни одна строка не потерялась); закрытые этапы и их хеши остаются как есть.</li>
        <li><b>Что из этого читают.</b> <code>/kit:report</code> собирает отчёт заказчику за период: шаги — по ID в заголовках коммитов, их строки — из журнала.</li>
      </ul>
    </div>
  </div>
</section>

<section id="server">
  <h2>Работа на сервере <span class="cmd">/kit:server</span></h2>
  <div class="rule-box"><strong>Правило согласия.</strong> Чтение — сразу: <code>ls</code>, <code>md5sum</code>, логи, SELECT, <code>inventory.php</code>. Любое изменение — только после вопроса с точной командой или кодом и явного «да». Одно согласие — одно действие. Пароли вводит только пользователь: SSH — по ключу (<code>BatchMode=yes</code> пароль не спросит), в админку сайта он входит сам.</div>
  ${fig('serverChannel', 'Канал выбирается по параметрам проекта. Код 3 по SSH разбирается по причине: отказ во входе можно обойти файл-каналом, смену отпечатка сервера — нельзя (это может быть подмена), а обрыв во время изменяющего кода означает, что изменение могло пройти, — повторять его нельзя, только проверить чтением и спросить.')}
  <h3>Файл-канал kit-exec.php</h3>
  <p>Нужен для Битрикса без SSH. Это не консоль: код одной задачи вшит в файл при сборке, из запроса файл ничего не выполняет. Номер запуска <code>?run=</code> — не секрет, а сверка «тот ли это файл»: старый файл, который ещё не заменили, при открытии нового адреса называет свой номер и ничего не делает. Без проверки <code>php -l</code> файл не собирается: ошибку компиляции на сервере увидел бы любой посетитель раньше, чем PHP дошёл бы до проверки прав.</p>
  ${fig('kitExec', 'Верхний ряд — как файл попадает на сервер, нижний — что он делает при открытии. Проверка администратора стоит после ядра Битрикса, поэтому права настоящие. В конце работы файл удаляет себя сам — тоже изменяющим запуском, с согласия.')}
  <h3>Как читать ответ страницы</h3>
  <div class="tbl"><table>
    <thead><tr><th>На странице</th><th>Что это значит</th><th>Что делать</th></tr></thead>
    <tbody>
      <tr><td><code>KIT-RUN &lt;свой номер&gt;</code> без «код не выполнялся»</td><td>код выполнен</td><td>вывод — результат; адрес больше не открывать</td></tr>
      <tr><td>«kit: только для администратора» (403)</td><td>администратор не вошёл</td><td>вкладку вперёд, пользователь входит в <code>/bitrix/admin/</code>, открыть снова</td></tr>
      <tr><td><code>KIT-RUN</code> с чужим номером, 404 или страница сайта</td><td>новый файл ещё не доехал</td><td>ждать 5–10 секунд, до 6 попыток, потом просить проверить заливку</td></tr>
      <tr><td>«код не выполнялся»</td><td>адрес без верного <code>?run</code></td><td>открыть адрес из вывода <code>kit-exec.js</code></td></tr>
      <tr><td>Parse error, сбой <code>init.php</code> без <code>KIT-RUN</code></td><td>упало до проверки прав</td><td>искать причину; повтор не поможет</td></tr>
      <tr><td>пусто, 500/502/504, обрыв</td><td>неизвестно: <code>KIT-RUN</code> мог застрять в буфере</td><td>чтение — повторить можно; изменение — не открывать, проверить чтением и спросить</td></tr>
      <tr><td>«headers already sent»</td><td>сайт что-то вывел раньше заголовков</td><td>на этом сайте канал не заработает — нужен SSH</td></tr>
    </tbody>
  </table></div>
  <p>Остаточный риск оставлен сознательно: пока файл с изменяющим кодом лежит на сервере, тот же адрес выполнит код ещё раз. Поэтому такую страницу открывают один раз, вкладку не перезагружают и по истории на неё не возвращаются. При автозаливке файл уезжает и на тот сервер, куда льёт PhpStorm, — удалять его в конце нужно на каждом.</p>
  <h3>Удаление файлов — delete-list.php</h3>
  <ol class="chain">
    <li><span><code>$dryRun = true</code>: список и куда лягут копии</span></li>
    <li><span class="u">«Выполнить по-настоящему?» — «да»</span></li>
    <li><span>копия в <code>~/kit-backup/&lt;дата&gt;/…</code>, сверка md5, затем <code>unlink</code></span></li>
    <li><span>снаружи 404, отметка ✅ в плане выкладки</span></li>
  </ol>
  <p>Каждый путь проверяется через <code>realpath</code>: внутри <code>$base</code>, файл, не симлинк, под узкую маску (<code>*.php.back*</code>, а не <code>*.back*</code> — под неё попал бы <code>jquery.backstretch.js</code>); маски <code>*</code> и <code>*.*</code> не принимаются. Стоп-лист не удаляется никогда: <code>.htaccess</code>, <code>.settings.php</code>, <code>dbconn.php</code>, <code>.env</code>, а в корне ещё <code>index.php</code>, <code>urlrewrite.php</code>, <code>robots.txt</code>, <code>sitemap*.xml</code>. Копия не удалась — файл остаётся; места меньше, чем копии плюс 100 МБ, — стоп.</p>
  <h3>Чем каналы отличаются</h3>
  <div class="tbl"><table>
    <thead><tr><th></th><th>SSH</th><th>Файл-канал</th></tr></thead>
    <tbody>
      <tr><td>Где работает код</td><td>PHP CLI на сервере, код идёт через stdin</td><td>веб-запрос к сайту</td></tr>
      <tr><td>Режимы проекта</td><td>любой; bitrix — с ядром Битрикса</td><td>только bitrix</td></tr>
      <tr><td>Кто такой <code>$USER</code></td><td>никто, права снимает <code>NOT_CHECK_PERMISSIONS</code></td><td>вошедший администратор</td></tr>
      <tr><td>Предел времени</td><td><code>--timeout</code> 90 с + 10 с запаса — меньше лимита Bash в 120 с</td><td><code>max_execution_time</code> и таймаут веб-сервера</td></tr>
      <tr><td>Владелец созданных файлов</td><td>пользователь SSH (BitrixVM — входить под <code>bitrix</code>)</td><td>пользователь веб-сервера</td></tr>
      <tr><td>Обрыв при изменении</td><td>код 3 — результат неизвестен</td><td>пустая страница или 5xx — результат неизвестен</td></tr>
    </tbody>
  </table></div>
  <p>Библиотека скриптов работает в обоих каналах: <code>inventory.php</code> — окружение, сайты и шаблоны, модули, инфоблоки, HL-блоки, файлы <code>b_file</code>; <code>check-files.php</code> — сверка файлов с локальными по md5 (код готовит <code>md5-check.js</code>); <code>delete-list.php</code> — удаление строгим списком. Проектные копии с конкретными путями лежат в <code>.kit/scripts/NN-имя.php</code>: в git есть, на сервер не уезжают никогда (<code>.kit</code> всегда в «Не выкладывать», при «Документы на сервере: да» <code>scripts</code> исключена поимённо).</p>
</section>

<section id="sync">
  <h2>Синхронизация с продом <span class="cmd">/kit:sync</span></h2>
  <p>С 3.4.0. Прод меняют не только через kit: клиент правит файлы по FTP и в админке, обновления ядра и решений переписывают шаблоны. Синхронизация забирает в git то, что поменяли на сервере без нас, — прод главный. Запускается только по просьбе пользователя: <code>/kit:sync</code> или «синхронизируй с продом»; хуков у неё нет, при старте сессии kit о проде молчит. Работает в kit-проекте с адресом сервера окружения («Прод» / «Дев») или «SSH прод» / «SSH дев», иначе — код 2 «синхронизировать не с чем». Вся логика — в <code>prod-sync.js</code>: правила и отметка — <code>lib/prod.js</code>, сценарии сервера по SSH — <code>lib/prod-ssh.js</code>, без SSH — <code>lib/prod-ftp.js</code>.</p>
  <ol class="chain">
    <li><span>сверка одним подключением: md5 и размеры; CRLF и LF — одна версия</span></li>
    <li><span>три версии: база, HEAD, сервер</span></li>
    <li><span>забор байт в байт, совмещение с нашими правками</span></li>
    <li><span>коммит <code>Прод: изменения без kit на ГГГГ-ММ-ДД (N файлов)</code> через <code>kit-commit.js</code> (очень много путей — несколько подряд)</span></li>
    <li><span>одна строка итога</span></li>
  </ol>
  <div class="tbl"><table>
    <thead><tr><th>Сервер</th><th>HEAD</th><th>Что это значит</th><th>Что делает синхронизация</th></tr></thead>
    <tbody>
      <tr><td>= база</td><td>любой</td><td>на сервере без нас не меняли</td><td>ничего: наше незалитое остаётся</td></tr>
      <tr><td>≠ база</td><td>= база</td><td>изменили без нас</td><td>забрать версию сервера; удалённое там и новый код — по ответу (с 3.4.1)</td></tr>
      <tr><td>= HEAD</td><td>≠ база</td><td>наше уже на сервере</td><td>ничего</td></tr>
      <tr><td>≠ база и ≠ HEAD</td><td>≠ база</td><td>менялось и у нас, и без нас</td><td>совместить (<code>git merge-file</code>) в рабочую копию, мимо коммита синхронизации</td></tr>
    </tbody>
  </table></div>
  <p><b>База</b> — коммит последней строки «Залито на …» плана выкладки (нет — первый коммит репозитория), а у путей, которые после неё менял коммит синхронизации своего окружения, — версия из самого нового такого коммита. Сервер совпал с рабочей копией — это наша незакоммиченная правка, уже на сервере: не трогается. CRLF и LF — одна версия.</p>
  <div class="cols">
    <div>
      <ul>
        <li><b>Не забирается.</b> Исключённое <code>.gitignore</code>, «Не выкладывать», служебные файлы git (<code>.gitignore</code>, <code>.gitattributes</code> в любой папке) и исключённое у сервера автозаливки PhpStorm (Excluded Paths) — вне синхронизации: не сверяются, не забираются, не удаляются и не возвращаются к HEAD (<code>syncRules</code> в <code>lib/prod.js</code>, по SSH и без SSH). При «Claude по SSH» исключённое в PhpStorm заливает <code>ssh-deploy.js</code> — оно сверяется как файлы сайта, но нет на сервере — у нас не удаляется («Оставлено у нас», один раз). Архивы и бэкапы (<code>*.zip</code>, <code>*.tar.gz</code>, <code>*.tgz</code>, <code>*.sql</code>, <code>*.bak</code>, <code>*.old</code>, <code>*.orig</code>, <code>*.orig.*</code>, <code>*.orig2</code>, <code>_*.back*</code>, с 3.4.1 и копии стилей и кода — расширение на <code>_</code> (<code>*.cs_</code>, <code>*.ph_</code>), <code>*-orig</code>…), файлы больше 10 МБ, запрещённое к коммиту (встроенный список <code>secret-scan.js</code> — <code>dbconn.php</code>, <code>.settings.php</code> ядра, <code>.env</code>, <code>*.pem</code>… — и «Не коммитить»), недопустимое имя и файл с секретом (находки <code>secret-scan.js</code>, как у коммита) остаются на сервере и называются один раз — список названных в отметке <code>.kit/prod.json</code> (<code>named</code>). Больше 50 МБ за раз — остановка до записи (по SSH — до скачивания): «Забрать всё» (<code>--big-ok</code>) / «Не забирать папки» (в <code>.gitignore</code>) / «Отложить». По SSH при автозаливке PhpStorm и File Watchers на забираемом — вопрос до записи (<code>--watchers-ok</code>).</li>
        <li><b>Только по ответу</b> (с 3.4.1). Файл из git, которого нет на сервере, синхронизация у нас сама не удаляет — его могли туда никогда не заливать; новый код с сервера (<code>.php</code>, <code>.js</code>, <code>.htaccess</code>, <code>.user.ini</code>… — <code>newCode</code> в <code>lib/prod.js</code>) и любой новый файл в новой папке корня сайта сама не забирает — так выглядит и страница клиента, и подброшенный код. До любой записи (по SSH — до скачивания) — один вопрос со списком на оба случая: «Удалить у нас» (<code>--delete-ok</code>) / «Оставить у нас» (<code>--keep-deleted</code>) / «Отложить» и «Забрать» (<code>--new-ok</code>) / «Не забирать» (<code>--new-skip</code>) / «Отложить». Флаг ответа несёт отпечаток списка (<code>--new-ok=1a2b3c4d</code> — 8 знаков md5 путей): пока отвечали, список изменился — вопрос заново. Ответы «Оставить у нас», «Не забирать» и «Забрать» — в <code>answered</code> отметки (отдельно от <code>named</code>): дальше без вопроса, итог называет их один раз; не прошедшее обычные проверки после «Забрать» (секрет и др.) заберётся без вопроса, когда пройдёт; передумали — убрать путь оттуда. На сервере нет больше 20 файлов сайта и больше 10 % всех — в вопросе строка «проверь „SSH …“», первый вариант — «Отложить» (Рекомендую). <code>--check</code> не спрашивает: «нет на сервере: N (спросит синхронизация)». Без SSH удалённые не видны; новый код из скачанного — тот же вопрос, не забранный лежит в рабочей копии вне git.</li>
        <li><b>Конфликт.</b> Не совместилось — рабочая копия файла не тронута (без SSH — возвращена к HEAD), версии сервера и базы — во временной папке вне проекта, остальное синхронизируется (код 1); по каждому файлу: «Совместить вручную» / «Оставить нашу» / «Взять версию сервера».</li>
        <li><b>Остановка после записи.</b> Пути забора до записи — в <code>pending</code> отметки: «Повторить» вернёт их к HEAD и доведёт синхронизацию (без SSH — разберёт скачанное заново, без отката), «Отменить» (<code>--abort</code>) вернёт к HEAD; наши правки, совмещённое и изменённое после остановки не трогаются. Без SSH новые файлы из скачанного (в <code>pending</code> — с пометкой <code>ftp</code>) отмена не удаляет: оставляет в рабочей копии и называет. При автозаливке Always повтор по SSH и отмена — код 1 до любой записи: откат к HEAD уехал бы на сервер, сначала выключить автозаливку.</li>
      </ul>
    </div>
    <div>
      <ul>
        <li><b>Без SSH</b> (задан только адрес): правки файлов сайта в рабочей копии — предупреждение (<code>--dirty-ok</code>): скачивание их затрёт, а правки файлов, которые оно не перезапишет, уйдут в коммит синхронизации как изменения сервера; совмещение — только с HEAD; затем корни для скачивания по FTP в PhpStorm (Tools → Deployment → Download from …) — без ядра, загрузок и локальных настроек; «Скачал» — разбор <code>--ftp-done</code> по тем же правилам. При автозаливке Always разбор не идёт — выключить её на время синхронизации (File → Save All) и потом включить обратно. «Отложить» после скачивания оставляет скачанное незакоммиченным — разобрать позже тем же <code>--ftp-done</code>. Разбор не удаляет ничего вне HEAD (новое не забираемое лежит в рабочей копии вне git — «удали сам») и не трогает «Не выкладывать»; удалённые на сервере и новые вне перечисленных папок по FTP не видны.</li>
        <li><b>Только посмотреть</b> (по SSH) — <code>--check</code>: ничего не пишет; без SSH <code>--check</code> даёт тот же список для скачивания, что и обычный запуск. Сессия в worktree — всегда так, и сверяется основная папка; без SSH в worktree — код 1, синхронизация в основной папке. Исполнитель Мэтта синхронизацию не запускает.</li>
        <li><b>Заливка после синхронизации.</b> <code>ssh-deploy.js</code> (и <code>--md5</code>) сверяет пути из коммитов синхронизации с их версией: совпало — «Не заливаю — уже на сервере, пришли синхронизацией», отличается (и шаг, вернувший файл к версии базы) — заливает или удаляет.</li>
        <li><b>Сервер.</b> Нужны <code>sh</code>, GNU <code>find</code> с <code>-printf</code>, <code>md5sum</code>, <code>base64</code>, <code>xargs -0</code>, <code>cut</code>, <code>mktemp -d</code>; файлы сайта синхронизация на сервере не меняет.</li>
      </ul>
    </div>
  </div>
  <div class="tbl"><table>
    <thead><tr><th>Код</th><th>Что</th></tr></thead>
    <tbody>
      <tr><td>0</td><td>синхронизация сделана или нечего забирать</td></tr>
      <tr><td>1</td><td>нужен ответ пользователя: нет на сервере, новый код, конфликт, объём, File Watchers, остановка после записи, шаги без SSH; с <code>--check</code> и в worktree — есть что забрать (без вопроса)</td></tr>
      <tr><td>2</td><td>синхронизировать не с чем, параметр неверный или на сервере нет папки сайта</td></tr>
      <tr><td>3</td><td>нет подключения, обрыв, вышло время, на сервере нет нужной команды или ответ сервера не разобран — «Повторить» / «Отложить»</td></tr>
      <tr><td>4</td><td>аргументы, git или отметка не записана</td></tr>
    </tbody>
  </table></div>
</section>

<section id="db">
  <h2>Снимок базы <span class="cmd">/kit:db</span></h2>
  <p>С 4.2.0. Код сайта и журнал лежат в git, а то, что живёт в базе Битрикса (инфоблоки и свойства, HL-блоки, пользовательские поля, настройки модулей, почтовые шаблоны, агенты), раньше нигде не учитывалось. Снимок кладёт структуру и настройки базы текстом в <code>.kit/db/</code> - один JSON на сущность, ключи по алфавиту, - и изменение базы видно в истории как обычная разница файлов: что поменяли мы на шаге и что клиент в админке. Только «Режим: bitrix» и SSH сервера окружения, на сервере только чтение.</p>
  <div class="cols">
    <div>
      <ul>
        <li><b>Как работает.</b> <code>db-snapshot.js</code> запускает <code>skills/server/scripts/db-snapshot.php</code> через <code>remote-php.js</code> одним подключением. PHP читает таблицы ядра (D7-подключение, ошибка SQL - исключение) и API инфоблоков и печатает один JSON между метками <code>KIT-DB-JSON-BEGIN</code> и <code>KIT-DB-JSON-END</code> - только ASCII, поэтому сайт в windows-1251 вывод не портит. Node отсеивает шум, маскирует секреты, раскладывает по файлам и сравнивает с прежним снимком: изменённое заменяет, исчезнувшее удаляет. Раздел, упавший на сервере, - в <code>errors</code>, его файлы остаются прежними.</li>
        <li><b>Что входит.</b> Сайты и шаблоны, типы инфоблоков, инфоблоки (поля, права групп, свойства, значения списков), HL-блоки, пользовательские поля, настройки модулей, почтовые события и шаблоны, агенты, группы; при <code>sale</code> и <code>catalog</code> - справочники магазина. Не входит: элементы, разделы, пользователи, заказы, счётчики, время.</li>
      </ul>
    </div>
    <div>
      <ul>
        <li><b>Шум и секреты.</b> Поля времени и счётчики удаляются на любой глубине; настройки с <code>~</code> и из списка <code>NOISY_OPTIONS</code> (проверка обновлений, бэкап по расписанию, Marketplace…) не входят - повтор без изменений на сайте даёт пустую разницу. Значение настройки с именем как у секрета (<code>pass</code>, <code>token</code>, <code>key</code>…) или с находкой <code>secret-scan.js</code> - <code>***</code>; коммит снимка проходит обычный secret-scan.</li>
        <li><b>Когда снимается.</b> <code>/kit:db</code> по просьбе: первый запуск создаёт <code>.kit/db/</code> и этим включает снимок. <code>/kit:step-done</code> - если шаг менял базу: снимок без <code>--commit</code> идёт в коммит шага (подготовка печатает «база: снимок включён», порядок - справка <code>step-done/reference/db.md</code>). <code>/kit:sync</code> - после синхронизации, отдельным коммитом «БД прода: снимок - …» (не заголовок синхронизации). <code>.kit/db</code> на сервер не уезжает (<code>KIT_LOCAL</code>).</li>
      </ul>
    </div>
  </div>
  <div class="tbl"><table>
    <thead><tr><th>Код</th><th>Что</th></tr></thead>
    <tbody>
      <tr><td>0</td><td>снято (изменений может не быть)</td></tr>
      <tr><td>1</td><td>PHP на сервере завершился с ошибкой</td></tr>
      <tr><td>2</td><td>не «Режим: bitrix», SSH не задан или коммит снимка не сделан</td></tr>
      <tr><td>3</td><td>нет подключения, обрыв, вышло время</td></tr>
      <tr><td>4</td><td>аргументы, PHP вернул не снимок, ошибка записи</td></tr>
    </tbody>
  </table></div>
</section>

<section id="visual">
  <h2>Снимки «до/после» <span class="cmd">/kit:visual</span></h2>
  <p>Нужны перед обновлением ядра, модулей или шаблона и после каждого шага, который может задеть вид страниц. Снимаются гость и администратор, ширины 1920 и 390.</p>
  ${fig('visual', 'Контрольный прогон check снимает эталон второй раз теми же настройками: всё, что разошлось между двумя одинаковыми прогонами, — шум, и дальше он не считается отличием.')}
  <div class="cols">
    <div>
      <h3>Порядок разбора сравнения</h3>
      <ol>
        <li><b>Статусы и ошибки</b> — смена статуса (200 → 500), редирект, USER_ID, новые JS-ошибки и ответы ≥ 400. Это главное.</li>
        <li><b>Отличается</b> — Claude открывает дифф-картинку и оба снимка и смотрит сам, плюс пропавшие и новые строки текста.</li>
        <li><b>В пределах шума</b> и «не снимали» — только упоминание.</li>
      </ol>
    </div>
    <div>
      <h3>Особенности</h3>
      <ul>
        <li>Текст сравнивается с точностью до чисел (цифры → <code>#</code>): таймер или «Найдено 12» шумом и останутся. Смена статуса между одинаковыми прогонами шумом не бывает.</li>
        <li>Снимки из-под админа — только локально: <code>.kit/visual</code> не коммитится и не выкладывается, инструмент сам кладёт туда <code>.gitignore</code>.</li>
        <li>Опасные адреса (выход, <code>action=</code>, <code>sessid=</code>, удаление, <code>/bitrix/</code>) не снимаются; <code>"unsafe": true</code> — с согласия на конкретный адрес.</li>
        <li>Нужен установленный Google Chrome. Метки — латиницей: <code>after-10.5a</code>.</li>
      </ul>
    </div>
  </div>
  <div class="tbl"><table>
    <thead><tr><th>Код</th><th>Что</th></tr></thead>
    <tbody>
      <tr><td>0</td><td>норма</td></tr>
      <tr><td>1</td><td>страницы не снялись, или в сравнении отличия сверх шума</td></tr>
      <tr><td>2</td><td>аргументы или <code>pages.json</code>: опасный адрес, опечатка, метка с другого адреса</td></tr>
      <tr><td>3</td><td>нет сессии входа или она истекла — снова <code>login</code></td></tr>
      <tr><td>4</td><td>защита выкладки: PhpStorm зальёт снимки на сервер</td></tr>
      <tr><td>5</td><td>нет зависимостей или Chrome</td></tr>
    </tbody>
  </table></div>
</section>

<section id="report">
  <h2>Отчёт для заказчика <span class="cmd">/kit:report</span></h2>
  <p>С 2.12.0. Собирает из журнала, git и плана выкладки текст для задачи Битрикс24 или письма: что сделано, что выложено на сайт, что нужно подтвердить, открытые вопросы и что дальше. Пишет для заказчика: без хешей, путей, имён файлов, внутренних названий и подробностей разработки; пустые разделы не выводит.</p>
  <ol class="chain">
    <li><span>период: дата из аргумента, иначе с прошлого отчёта, иначе с начала текущего этапа</span></li>
    <li><span>сделано — шаги из коммитов за период (по ID в заголовке) и их строки в журнале</span></li>
    <li><span>выложено — строки «Залито»; при автозаливке — шаги, закоммиченные в периоде</span></li>
    <li><span>подтвердить — решения за период, которые касаются заказчика</span></li>
    <li><span>дата отчёта — заметкой во входящие; следующий /kit:step-done пишет её в «Справочник»</span></li>
  </ol>
</section>

<section id="udalennyj">
  <h2>Удалённый репозиторий и работа с другого компьютера</h2>
  <p>С 2.5.0 git проекта можно держать в закрытом удалённом репозитории (GitHub, GitLab, корпоративный сервер). Тогда заболели или работаете из дома — достаточно <code>git clone</code>: вместе с кодом придут журнал, решения, план выкладки, правила и скрипты. Репозиторий создаёте вы — закрытым и пустым, вход тоже ваш; подключает его <code>/kit:project-init</code> (параметр «Удалённый репозиторий: origin»).</p>
  <ol class="chain">
    <li><span>шаг проверен</span></li>
    <li><span>один коммит (kit-commit.js)</span></li>
    <li><span>первый раз: <code>secret-scan --history</code></span></li>
    <li><span><code>git push -u origin HEAD</code></span></li>
  </ol>
  <ul>
    <li>На другой машине: плагин, <code>git clone</code> в ту же папку (параметр «PHP» — путь на машине, и он в git), сервер выкладки в PhpStorm (<code>.idea</code> не в git), свой SSH-ключ, зависимости снимков заново, скиллы Битрикса — через <code>/kit:project-init</code>.</li>
    <li>Работать с одного компьютера за раз: при старте хук сверит ветку с удалённой, и Claude подтянет чужие коммиты, <code>/kit:step-done</code> отправит свои; разошлись — Claude остановится и спросит.</li>
    <li>Адрес с логином или токеном внутри не принимается; перед первой отправкой проверяется вся история — секрет из старых коммитов остановит отправку.</li>
  </ul>
</section>

<section id="project-init">
  <h2>Подготовка проекта <span class="cmd">/kit:project-init</span></h2>
  <p>Запускается только командой. В существующем проекте дополняет недостающее и ничего не перезаписывает. Порядок важен — особенно пункт 7.</p>
  <ol class="steps">
    <li><b>Разведка, только чтение.</b> git и его настройки, файлы kit, признаки старого формата (из правила хука), признаки Битрикса (<code>bitrix/</code>, <code>local/</code>, <code>urlrewrite.php</code>), <code>.idea</code>: автозаливка, серверы, домен из <code>webServers.xml</code>, File Watchers.</li>
    <li><b>Вопросы</b> — не больше четырёх за раз, найденное разведкой — первым с пометкой «(Рекомендую)»: режим и окружение; затем адрес сервера, задача, исключения, вотчеры; удалённый репозиторий и «Ставить скиллы Битрикса?» (с 3.0.0 — при каждом запуске); с 3.3.0 там же «Вести проект по системе Мэтта Покока?» — тоже при каждом запуске.</li>
    <li><b>Версия PHP.</b> <code>site-probe.js</code> читает <code>X-Powered-By</code> прода и находит такой же <code>php.exe</code> в OSPanel — для хука <code>php -l</code>.</li>
    <li><b>SSH.</b> Псевдонимы из <code>~/.ssh/config</code> (с <code>Include</code>, только строки <code>Host</code>/<code>HostName</code>/<code>User</code>, ключи не открываются), затем <code>ssh-probe.js</code> — одно подключение: папка сайта и PHP CLI нужной версии. <span class="tag u">ветка</span>Новый хост — пользователь один раз входит сам; сменился отпечаток — стоп.</li>
    <li><b>Выкладка</b> (с 2.17.0) — когда окружение и SSH уже известны: окружение — один сервер, прод или дев; варианты «PhpStorm Always» / «Claude по SSH» (если SSH есть) / «вручную»; при автозаливке и «Claude по SSH» — вопрос «Документы на сервере» (при SSH — с 2.18.0).</li>
    <li><b>План на согласие</b> — таблица «что есть / что сделаю / что пропущу». Без согласия ничего не пишется.</li>
    <li><b>Автозаливка выключена, исключения PhpStorm — до любой записи.</b> На время настройки пользователь выключает автозаливку (Tools → Deployment → Automatic Upload, с 2.16.0) — записанное не уезжает на сервер. Исключения всё равно до любой записи: не выключили — <code>git init</code> и <code>settings.local.json</code> уехали бы автозаливкой. Затем сверка <code>--check</code>; при автозаливке — <code>.htaccess</code> и проверка снаружи.</li>
    <li><b>Git, если его нет.</b> <code>autocrlf=input</code>, <code>quotepath=false</code>, <code>.gitignore</code> по шаблону режима, <code>secret-scan --all</code> по всему, что попадёт в коммит, первый коммит <code>0.1</code> скриптом <code>kit-commit.js</code>. <span class="tag u">ветка</span>Нашёлся секрет — исключить путь или убрать секрет; варианта «это не секрет» нет.</li>
    <li><b>Файлы kit.</b> <code>.claude/.htaccess</code>, <code>.claude/CLAUDE.md</code> из шаблона (или дописать только раздел параметров), <code>.kit/.htaccess</code>, журнал и план выкладки в <code>.kit</code> (с 4.0.0). Шаблоны собираются во временной папке и пишутся одной записью, когда не осталось ни одного <code>{{…}}</code>.</li>
    <li><b>Проверка снаружи.</b> <code>check-closed.js</code> запрашивает каждый файл <code>.claude</code> и <code>.kit</code> (по умолчанию - обе папки, с 4.0.0) по каждому адресу: 404, 403 и 401 — норма, «ОТКРЫТ» или редирект — стоп и разбор.</li>
    <li><b>Битрикс: скиллы</b> (с 2.7.0; с 3.0.0 — отдельным вопросом). Ответ «Да» — <code>bitrix-skills.js</code> ставит в <code>.claude/skills</code> свежие версии скиллов из bxmaximum/bitrix-framework-skills (без <code>bitrix24-*</code>) и bitrix-tools/best-practice — 46 штук, уже поставленные обновляет; «Нет» — не трогает. В правила проекта — строка «код на Битриксе — по этим скиллам». В git и на сервер скиллы не попадают.</li>
    <li><b>Система Мэтта</b> (с 3.3.0). «Да» — <code>claude plugin install mattpocock-skills@claude-plugins-official --scope project</code> (или <code>enable</code>, если стоит выключенным) и <code>claude plugin disable superpowers@claude-plugins-official --scope project</code>; сверка <code>matt-skill.js --status</code>; нужен перезапуск сессии. Сессия в <code>.claude/worktrees/…</code> — команды <code>claude plugin</code> не запускаются (плагин встал бы на worktree): пользователя просят открыть сессию в основной папке. <code>install</code> не нашёл маркетплейс <code>claude-plugins-official</code> — с согласия <code>claude plugin marketplace add anthropics/claude-plugins-official</code> и повтор. «Нет» после «да» — плагин Мэтта выключается, superpowers включается обратно; глоссарий, ADR и папки тем остаются. Плагин не скачался — параметр всё равно «да», хук напомнит.</li>
    <li><b>Переезд на формат kit 4.0</b> (с 4.0.0; признаки kit 3.0 - с 3.0.0), если хук нашёл старый формат, только в главном чате: строка плана на каждый признак. Журнал в <code>.claude/docs</code> (kit 3.x) - скрипт <code>kit-migrate.js</code>: сначала исключения PhpStorm и <code>check-closed --dirs .claude/docs</code> (старые копии на сервере), затем <code>--check</code> (что куда переедет, что останется незакоммиченным, препятствия - код 1, нечего переносить - код 0), затем <code>--go --id &lt;ID&gt;</code>. Журнал в <code>docs/</code> - перенос в <code>.kit</code> по таблице «файл → куда». Остальное - журнал на части, столбец «Как проверено», новая таблица решений, старые «Окружение» и «Выкладка», строки «Код пишет» и «Коммит»; в конце - проверка хуком. Отказ - kit 4.0 в проекте шаги не закрывает.</li>
    <li><b>Что делает <code>kit-migrate.js --go</code>.</b> <code>.claude/docs/X</code> → <code>.kit/X</code> (снимки - в <code>.kit/visual/</code>), <code>.claude/scripts/X</code> → <code>.kit/scripts/X</code>, <code>.claude/kit-inbox.jsonl</code> → <code>.kit/inbox.jsonl</code>, <code>.claude/kit-prod.json</code> → <code>.kit/prod.json</code>; <code>.kit/.htaccess</code> - первым. Параметры «Журнал», «План выкладки», «Не выкладывать» (+ <code>.kit</code>), «Версия kit» и строки <code>.gitignore</code> правит сам; пути в тексте правил <code>.claude/CLAUDE.md</code> - Claude с согласия. В индекс - переименования с содержимым из HEAD, коммит - только индекса: незакоммиченная работа остаётся незакоммиченной по новым путям, неотслеживаемые файлы просто переносятся. Затем <code>secret-scan --cached</code>, коммит <code>&lt;ID&gt;: переезд на kit 4.0 - …</code> и самопроверка: в коммите только переименования и правки параметров, <code>git status</code> - те же изменения по новым путям. Коды: 2 - нельзя, ничего не изменено (в индексе подготовленные изменения, путь в <code>.kit</code> занят…); 3 - сбой посреди переноса или расхождение самопроверки (историю не чинит). При «Claude по SSH» и «Документы на сервере: да» следом <code>ssh-deploy.js --docs --go --base &lt;коммит до переезда&gt;</code> - документы <code>.kit</code> на сервер и удаление старых копий <code>.claude/docs</code>; иначе старые копии - в «Удалить с сервера».</li>
    <li><b>Закрытие.</b> При автозаливке пользователь включает её и заливает записанное, пока она была выключена (<code>.claude/.htaccess</code> и <code>.kit/.htaccess</code> — первыми), затем проверка снаружи. <code>/kit:step-done</code> — шаг <code>0.2</code> закрывает этап 0: он только инициализация (с 2.16.0), рабочие шаги начинаются с <code>1.1</code>. Шаг переезда — очередной шаг текущего этапа, а без открытого этапа — первый шаг нового этапа «переезд на kit 4.0». После переезда чаты этапов, открытые до него, знают старые пути - их закрыть и начинать новые.</li>
  </ol>
</section>

<section id="matt">
  <h2>Система Мэтта Покока <span class="cmd">/kit:matt</span></h2>
  <p>Для больших работ, которые не влезут в одну-две сессии. Система Мэтта (<a href="https://github.com/mattpocock/skills">mattpocock/skills</a>, лицензия MIT) — отдельный плагин <code>mattpocock-skills</code>; kit его не копирует и не переводит, а ставит на проект и задаёт правила его работы — так же, как уже живёт с superpowers. Включается только ответом «да» на вопрос <code>/kit:project-init</code> и параметром «Система Мэтта: да»; по ходу работы Claude её не предлагает. В проекте Мэтта superpowers выключен.</p>
  <ul>
    <li><b>Мелкая задача</b> — без карты и тикетов: сделать и закрыть <code>/kit:step-done</code>. <b>Большая</b> — Claude вызывает навык <code>/kit:matt</code>; маршрут (карта <code>wayfinder</code>, или грилинг → <code>to-spec</code> → <code>to-tickets</code>, или сразу сделать) предлагает пользователю вопросом.</li>
    <li><b>Общая сессия</b> — координатор: держит карту и очередь тикетов, на каждый тикет запускает исполнителя, принимает отчёт; сама тикеты не решает. <b>Исполнитель</b> — подчинённая сессия приложения Claude, если нужен пользователь, иначе фоновый субагент; задание — по шаблону навыка; исполнитель не коммитит и не вызывает <code>/kit:step-done</code>. Навыки Мэтта «только по команде» инструментом Skill Claude не вызывает (платформа откажет) — читает их файлом, путь выдаёт <code>matt-skill.js</code>; отказ всё же пришёл — пользователь вводит <code>/mattpocock-skills:&lt;имя&gt;</code> сам.</li>
    <li><b>Приёмка.</b> Тикет = шаг kit <code>&lt;этап&gt;.&lt;номер тикета&gt;</code>; общая сессия закрывает его через <code>/kit:step-done</code> одним коммитом только с файлами тикета, в тикете — <code>Status: resolved</code>. Два этапа: подготовка (карта, спек, нарезка) и реализация (тикеты <code>&lt;тема&gt;-build/</code>). Шаг не по тикету, пока идёт этап Мэтта (мелкая задача, <code>/kit:project-init</code>), — <code>N.0а</code>, <code>N.0б</code>…: номера без буквы заняты тикетами.</li>
    <li><b>Без пользователя</b> — только по его слову и не при «PhpStorm Always» на проде (окружение не «дев», пустое — тоже прод); перед включением — вопрос о режиме разрешений: Auto, Bypass или Manual, где первый тикет идёт при пользователе: правки <code>.kit</code> он разрешает до конца сессии, запуск скриптов kit и проверок проекта — «больше не спрашивать» (иначе работа встанет на первой записи в <code>.kit</code> или на первом скрипте) — справка <code>reference/autonomous.md</code>. Тикет закрывается после проверок и ревью навыком <code>mattpocock-skills:code-review</code> в общей сессии без вопроса «Коммитить», с пометкой «принят без просмотра»; вопросы — в <code>## Comments</code> тикета; между тикетами — проверка лимитов; когда пользователь вернулся — разбор по одному тикету; в удалённый репозиторий такие коммиты уходят только после разбора (без пользователя <code>/kit:step-done</code> — без <code>--push</code>, даже если хук при старте велит отправить; шаги исправлений при разборе — тоже без него, отправка — когда разобраны все).</li>
    <li><b>Файлы</b> — в папке документов: <code>work/&lt;тема&gt;/</code> (<code>map.md</code>, тикеты, <code>spec.md</code>), <code>work/&lt;тема&gt;-build/</code>, <code>GLOSSARY.md</code>, <code>adr/</code>; в корень проекта — ничего (страж <code>guard-matt.js</code>). Трекер — эти локальные файлы по справке <code>reference/tracker.md</code> (поля, статусы, ответ в тикете); <code>/setup-matt-pocock-skills</code> не нужен. Закрытие этапа реализации переносит обе папки темы в <code>archive/</code> вместе.</li>
  </ul>
</section>

<section id="parametry">
  <h2>Параметры: кто что читает</h2>
  <p>Раздел «Параметры для агентов» в <code>.claude/CLAUDE.md</code> — единственная настройка проекта. Строки вида <code>- Ключ: значение</code>, списки через запятую; формат менять нельзя, его разбирают скрипты.</p>
  <div class="tbl"><table class="mx">
    <thead><tr><th>Параметр</th><th>session-start</th><th>php-lint</th><th>phpstorm-exclude</th><th>remote-check</th><th>secret-scan</th><th>check-closed</th><th>remote-php</th><th>kit-exec</th><th>visual</th><th>kit-step</th><th>kit-journal</th></tr></thead>
    <tbody>
      <tr><td>Режим</td><td></td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td>${dot}</td><td>${dot}</td><td></td><td></td></tr>
      <tr><td>Окружение</td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td>${dot}</td><td>${dot}</td><td></td><td>${dot}</td></tr>
      <tr><td>Выкладка</td><td>${dot}</td><td></td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td>${dot}</td></tr>
      <tr><td>Прод, Дев</td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td>${dot}</td><td>${dot}</td><td></td><td></td></tr>
      <tr><td>SSH прод, SSH дев</td><td></td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td></td><td></td><td></td><td></td></tr>
      <tr><td>PHP на сервере</td><td></td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td></td><td></td><td></td><td></td></tr>
      <tr><td>PHP</td><td></td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td></td><td></td><td></td></tr>
      <tr><td>Журнал</td><td class="all" colspan="11">все: по нему определяются kit-проект и папка документов</td></tr>
      <tr><td>План выкладки</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td></tr>
      <tr><td>Не выкладывать</td><td></td><td></td><td>${dot}</td><td></td><td></td><td>${dot}</td><td></td><td></td><td>${dot}</td><td></td><td></td></tr>
      <tr><td>Документы на сервере</td><td></td><td></td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td></td></tr>
      <tr><td>Не коммитить</td><td></td><td></td><td></td><td></td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td>Секреты</td><td></td><td></td><td></td><td></td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td>Система Мэтта (с 3.3.0)</td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>
      <tr><td>Удалённый репозиторий</td><td></td><td></td><td></td><td>${dot}</td><td></td><td></td><td></td><td></td><td></td><td>${dot}</td><td></td></tr>
    </tbody>
  </table></div>
  <p>«Система Мэтта» читают <code>session-start.js</code>, <code>guard-bash.js</code> и <code>guard-matt.js</code> (через <code>lib/matt.js</code>) и навык <code>/kit:matt</code>; строки нет — как «нет». <code>matt-skill.js</code> параметр не читает: он смотрит только <code>installed_plugins.json</code> и настройки проекта. «ID шага» скрипты не читают — по нему Claude называет шаги и закрывает их в <code>/kit:step-done</code>. «Удалённый репозиторий» читает ещё <code>kit-commit.js --push</code> из <code>/kit:step-done</code>; «Журнал» и «План выкладки» — ещё <code>/kit:report</code>, «Журнал» — <code>journal-split.js</code> и <code>decision-inbox.js</code>; «SSH прод/дев», «Не выкладывать» и «Документы на сервере» — ещё <code>ssh-deploy.js</code>; «Окружение», «Выкладка», «Прод» / «Дев», «SSH прод/дев», «План выкладки», «Не выкладывать», «Не коммитить», «Секреты» и «Удалённый репозиторий» — ещё <code>prod-sync.js</code> (<code>/kit:sync</code>, с 3.4.0). «Журнал», «План выкладки», «Не выкладывать» и «Версия kit» при переезде на 4.0 правит <code>kit-migrate.js</code>. Строки «Код пишет» и «Коммит» с 3.0.0 никто не читает. Пути в «Не выкладывать» и «Не коммитить»: со <code>/</code> — от корня проекта (<code>bitrix/</code> не задевает копии шаблонов в <code>local/templates/…/bitrix/</code>), без <code>/</code> — имя в любом месте пути; <code>X (кроме Y)</code> — исключение из правила.</p>
</section>

<section id="grabli">
  <h2>Грабли и чем они закрыты</h2>
  <div class="tbl"><table>
    <thead><tr><th>Грабля</th><th>Что делает kit</th></tr></thead>
    <tbody>
      <tr><td><code>cd</code> меняет каталог всей сессии</td><td>guard-bash запрещает; в Bash можно <code>( cd … &amp;&amp; … )</code>, в PowerShell — только абсолютные пути</td></tr>
      <tr><td>исполнитель Мэтта коммитит сам (<code>implement</code> велит коммитить)</td><td>в проекте Мэтта guard-bash отказывает <code>git commit</code>, <code>merge</code> локальной ветки, <code>revert</code>, <code>cherry-pick</code>, <code>am</code>: коммит — только <code>/kit:step-done</code> (<code>kit-commit.js</code>), тикет принимает общая сессия</td></tr>
      <tr><td>Мэтт заводит ветки и worktree (<code>prototype</code>, <code>wayfinder</code>, <code>implement-spec</code>): сессия остаётся на ветке, коммиты уходят туда, а при автозаливке файлы с диска ещё и уезжают на сервер</td><td>в проекте Мэтта при любой выкладке guard-bash отказывает создание веток и worktree в git, guard-matt — <code>EnterWorktree</code>, субагенту с <code>isolation: worktree</code> и подчинённой сессии с worktree; сессии, открытой в worktree, правила старта велят попросить открыть основную папку</td></tr>
      <tr><td>при автозаливке <code>git bisect</code>, <code>stash</code>, переход на старый коммит или <code>reset --hard</code> переписывают файлы на диске — старые версии уезжают на сервер (<code>diagnosing-bugs</code> предлагает бисекцию)</td><td>в проекте Мэтта при «PhpStorm Always» guard-bash отказывает перезапись рабочей копии (и <code>rebase</code>, <code>pull --rebase</code>, <code>restore --source</code>); бисекция — в копии: <code>git clone</code> во временную папку и <code>git -C &lt;копия&gt;</code>, такую цель страж пропускает</td></tr>
      <tr><td>Мэтт пишет <code>GLOSSARY.md</code>, <code>docs/adr/</code>, <code>.scratch/</code>, опросники и папки <code>teach</code> в корень, а на сайте это корень сайта</td><td>guard-matt отказывает запись в корень; место — папка документов (<code>GLOSSARY.md</code>, <code>adr/</code>, <code>work/&lt;тема&gt;/</code>)</td></tr>
      <tr><td>клиент или обновление поменяли прод без нас — следующая заливка затёрла бы их правки</td><td><code>/kit:sync</code> по просьбе пользователя (с 3.4.0): изменения сервера — в git одним коммитом синхронизации, наши незалитые шаги не теряются, совмещение с нашими правками; <code>ssh-deploy.js</code> пришедшее синхронизацией обратно не льёт</td></tr>
      <tr><td><code>sed -i</code> портит <code>\\</code> в неймспейсах PHP</td><td>guard-bash запрещает; PHP правится только через Edit</td></tr>
      <tr><td>ошибка синтаксиса PHP уезжает на прод автозаливкой</td><td>php-lint после каждой правки; при Always черновик — во временной папке</td></tr>
      <tr><td>журнал, скрипты, снимки или <code>.git</code> уезжают на сервер</td><td>Excluded Paths при каждом старте, <code>.claude</code> и <code>.kit</code> в «Не выкладывать», оба <code>.htaccess</code>, проверка снаружи <code>check-closed</code></td></tr>
      <tr><td>nginx отдаёт статику мимо <code>.htaccess</code></td><td><code>.claude</code> и <code>.kit</code> исключены целиком (<code>.kit</code> - при любом значении «Документы на сервере»: проектные PHP-скрипты не уедут и там, где <code>.htaccess</code> не действует); снимки только локально, visual при риске — код 4</td></tr>
      <tr><td>чат, запущенный из главного в той же папке, получает отказ приложения на правку <code>.claude</code> (с 02.12.2026, режим обхода разрешений)</td><td>документы и служебные файлы kit - в <code>.kit</code> (с 4.0.0), kit в <code>.claude</code> во время работы не пишет; правку <code>.claude/CLAUDE.md</code> чат этапа передаёт пользователю для главного чата</td></tr>
      <tr><td>переезд теряет историю git или незакоммиченную работу</td><td><code>kit-migrate.js</code>: переименования в индексе с содержимым HEAD, коммит только индекса, самопроверка «в коммите только переименования, <code>git status</code> - то же по новым путям»; повторный запуск - «нечего переносить»</td></tr>
      <tr><td>секрет попадает в коммит</td><td>secret-scan до и после <code>git add</code>, значения маскируются; подстановки шаблонов (<code>$key</code>, <code>{{…}}</code>, <code>#API_KEY#</code>) не считаются секретом</td></tr>
      <tr><td>кириллица в путях git</td><td><code>core.quotepath=false</code> во всех командах</td></tr>
      <tr><td><code>$arResult</code> исчезает из сообщения коммита</td><td>только одинарные кавычки; заголовок проверяется символ в символ</td></tr>
      <tr><td>Git Bash превращает <code>/путь</code> в <code>C:/Program Files/Git/…</code></td><td><code>MSYS_NO_PATHCONV=1</code> или PowerShell; <code>remote-php.js</code> ловит переписанный путь (код 4)</td></tr>
      <tr><td>чужая подпись в коммите</td><td>подпись дословно из инструкций основного агента, скрипт свою не подставляет</td></tr>
      <tr><td>изменяющий код выполнился дважды</td><td>SSH: код 3 = неизвестно, без повтора; файл-канал: <code>?run=</code>, одно открытие, вкладку не перезагружать</td></tr>
      <tr><td>удалили не тот файл</td><td>строгий список, узкие маски, стоп-лист, сухой прогон, копия с md5</td></tr>
      <tr><td>зависший PHP обрывает вызов</td><td>90 с + 10 с запаса меньше 120 с лимита Bash — приходит код 3, а не обрыв</td></tr>
      <tr><td>подмена сервера</td><td>«REMOTE HOST IDENTIFICATION HAS CHANGED» — стоп; <code>StrictHostKeyChecking=no</code> и <code>accept-new</code> не используются</td></tr>
      <tr><td>параметр <code>SSH прод</code> вида <code>-oProxyCommand=…</code></td><td>хост только <code>^[A-Za-z0-9_][A-Za-z0-9_.@-]*$</code>, без <code>-</code> в начале</td></tr>
      <tr><td>пароль в руках Claude</td><td>SSH только по ключу; в Chrome для снимков и в админку сайта входит пользователь</td></tr>
      <tr><td>заболел — продолжить работу не с чего</td><td>удалённый репозиторий: коммит уходит после каждого шага, при старте сессии — сверка; дома — <code>git clone</code></td></tr>
      <tr><td>закрытие шага съедает время и контекст</td><td>скрипты вместо агента-модели (с 3.0.0): <code>kit-step.js</code>, <code>kit-journal.js</code>, <code>kit-commit.js</code>; ядро <code>/kit:step-done</code> — 14 КБ, ветки — в справках</td></tr>
    </tbody>
  </table></div>
</section>

<section id="vypusk">
  <h2>Выпуск и обновление</h2>
  <ul>
    <li>Установленный плагин — копия в кэше <code>~/.claude/plugins/cache/claude-kit/kit/&lt;версия&gt;</code>. Claude Code работает с копией, а не с папкой репозитория.</li>
    <li>Без повышения <code>version</code> в <code>plugin.json</code> и <code>marketplace.json</code> обновления не будет: <code>claude plugin update</code> ответит, что версия последняя.</li>
    <li>Порядок выпуска: версия → слияние в <code>master</code> → <code>claude plugin marketplace update claude-kit</code> → <code>claude plugin update kit@claude-kit</code> → перезапуск сессий. Push на GitHub — только с согласия.</li>
    <li>Зависимости снимков и сессии входа лежат в <code>%LOCALAPPDATA%\\kit\\visual</code> — вне кэша, поэтому обновления плагина их не трогают.</li>
    <li>Переход на новую мажорную версию — раздел README «Переход на …». С 3.0.0 — <code>/kit:project-init</code> в каждом проекте (переезд на формат kit 3.0), с 4.0.0 - снова он же (переезд документов в <code>.kit</code>, только в главном чате): хук предложит его сам.</li>
    <li>Эта страница пересобирается при мажорном выпуске или когда выпуск добавляет или убирает команду, агента, хук, скрипт либо режим; общий спек заморожен на 2.18.0 — дальше спеки этапов и README.</li>
    <li>Проверить правки без выпуска: <code>claude --plugin-dir C:\\OSPanel\\home\\claude-kit\\plugins\\kit</code>.</li>
  </ul>
</section>
`;

// ---------- страница ----------
const figHtml = (key, cap) => `<figure><div class="fig-scroll">${diagrams[key].render()}</div><figcaption>${cap}</figcaption></figure>`;

const head = `<title>Устройство плагина kit</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&family=Unbounded:wght@600&display=swap">
<style>${css}</style>`;

const body = `<div class="page">
<header class="hero">
  <div class="eyebrow">claude-kit · плагин kit 4.2.0</div>
  <h1>Как устроен kit</h1>
  <p class="lede">${lede}</p>
  <dl class="inv">
    <div><dt>8</dt><dd>команд /kit:</dd></div>
    <div><dt>5</dt><dd>хуков</dd></div>
    <div><dt>25</dt><dd>node-скриптов</dd></div>
    <div><dt>4</dt><dd>PHP-скрипта для сервера</dd></div>
  </dl>
  <ul class="legend" aria-label="Условные обозначения на схемах">
    <li><span class="sw hook"></span>хук — срабатывает сам</li>
    <li><span class="sw skill"></span>команда /kit:</li>
    <li><span class="sw user"></span>пользователь, согласие или стоп</li>
    <li><span class="sw core"></span>Claude и ключевые узлы</li>
    <li><span class="sw ext"></span>внешнее: git, сервер, сайт, PhpStorm</li>
  </ul>
  <div class="gate">${gate}</div>
</header>
<div class="layout">
<nav class="toc" aria-label="Разделы">
  <p>Разделы</p>
  <ol>${toc.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ol>
</nav>
<main>
${main(figHtml)}
</main>
</div>
<footer>${footer}</footer>
</div>
`;

// ---------- Markdown для GitHub ----------
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

// Строчная разметка: code, b/strong, метки — в Markdown; код прячется на время, чтобы «<…>» внутри него не сочли тегом.
function inline(h) {
  const codes = [];
  const keep = (t) => {
    const v = decode(t);
    codes.push(v.includes('`') ? '`` ' + v + ' ``' : '`' + v + '`');
    return '\u0000' + (codes.length - 1) + '\u0000';
  };
  let s = h;
  s = s.replace(/<span class="tag u">([^<]*)<\/span>/g, (m, t) => '**' + t[0].toUpperCase() + t.slice(1) + ':** ');
  s = s.replace(/<span class="dot"[^>]*><\/span>/g, '●');
  s = s.replace(/<span class="cmd">([^<]*)<\/span>/g, (m, t) => keep(t));
  s = s.replace(/<code>([\s\S]*?)<\/code>/g, (m, t) => keep(t));
  s = s.replace(/<\/?(b|strong)>/g, '**');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/\s+/g, ' ').trim();
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => codes[+i]);
}

function table(inner) {
  const rows = [...inner.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => {
    const cells = [];
    for (const c of r[1].matchAll(/<(th|td)([^>]*)>([\s\S]*?)<\/\1>/g)) {
      cells.push(inline(c[3]).replace(/\|/g, '\\|') || ' ');
      const span = /colspan="(\d+)"/.exec(c[2]);
      for (let i = 1; span && i < +span[1]; i++) cells.push(' ');
    }
    return '| ' + cells.join(' | ') + ' |';
  });
  const n = (rows[0].match(/ \| /g) || []).length + 1;
  return [rows[0], '|' + ' --- |'.repeat(n), ...rows.slice(1)].join('\n');
}

function htmlToMd(html) {
  const out = [];
  const BLOCK = /<(h2|h3|p|pre|ul|ol|table)\b([^>]*)>([\s\S]*?)<\/\1>|@@FIG (\w+)@@|<div class="rule-box">([\s\S]*?)<\/div>/g;
  for (const m of html.matchAll(BLOCK)) {
    const [, tag, attrs, inner, figKey, rule] = m;
    if (figKey) {
      const d = diagrams[figKey];
      out.push(`![${d.alt}](img/${FIGS[figKey]}.svg)\n\n*${figCaps[figKey]}*`);
    } else if (rule !== undefined) {
      out.push('> ' + inline(rule));
    } else if (tag === 'h2') {
      out.push('## ' + inline(inner));
    } else if (tag === 'h3') {
      out.push('### ' + inline(inner));
    } else if (tag === 'p') {
      out.push(inline(inner));
    } else if (tag === 'pre') {
      out.push('```text\n' + decode(inner).replace(/^\n/, '') + '\n```');
    } else if (tag === 'table') {
      out.push(table(inner));
    } else {
      const items = [...inner.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x) => inline(x[1]));
      if (attrs.includes('chain')) out.push(items.join(' → '));
      else out.push(items.map((t, i) => (tag === 'ol' ? (i + 1) + '. ' : '- ') + t).join('\n'));
    }
  }
  return out.join('\n\n');
}

// Якоря заголовков, как их делает GitHub: строчные, без знаков, пробелы — дефисы.
const slug = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

const figCaps = {};
const figMd = (key, cap) => { figCaps[key] = cap; return `\n@@FIG ${key}@@\n`; };
const mainMd = main(figMd);
const h2 = Object.fromEntries([...mainMd.matchAll(/<section id="([^"]+)">\s*<h2>([\s\S]*?)<\/h2>/g)].map((m) => [m[1], inline(m[2])]));

const md = `# Как устроен kit

<!-- Файл собирается командой node .kit/work/overview/build/build.js — правьте build.js и diagrams.js, а не этот файл. -->

${lede}

**7** команд \`/kit:\` · **5** хуков · **24** node-скрипта · **3** PHP-скрипта для сервера

**Цвета на схемах:** оранжевый — хук, срабатывает сам; синий — команда \`/kit:\`; красный — пользователь, согласие или стоп; жирная рамка — Claude и ключевые узлы; пунктир — внешнее: git, сервер, сайт, PhpStorm.

> ${inline(gate)}

Та же страница с навигацией — [overview.html](overview.html): скачать и открыть в браузере.

**Разделы:** ${toc.map(([id, t]) => `[${t}](#${slug(h2[id])})`).join(' · ')}

${htmlToMd(mainMd)}

---

${inline(footer)}
`;

// ---------- запись ----------
fs.mkdirSync(path.join(OUT, 'img'), { recursive: true });
for (const [key, file] of Object.entries(FIGS)) {
  fs.writeFileSync(path.join(OUT, 'img', file + '.svg'), diagrams[key].render({ standalone: true }));
}
fs.writeFileSync(path.join(OUT, 'overview.html'),
  '<!doctype html>\n<html lang="ru">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
  + head + '\n</head>\n<body>\n' + body + '</body>\n</html>\n');
fs.writeFileSync(path.join(OUT, 'overview.md'), md.replace(/\n{3,}/g, '\n\n'));

const ai = process.argv.indexOf('--artifact');
if (ai > 0 && process.argv[ai + 1]) fs.writeFileSync(process.argv[ai + 1], head + '\n' + body);

console.log('Собрано: overview.html, overview.md, img/*.svg (' + Object.keys(FIGS).length + ')');
if (warnings.length) console.log('Текст может не влезть в блок:\n' + warnings.join('\n'));
