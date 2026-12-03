'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { gitRepo, git, writeFiles, runScript, makeProject } = require('./helpers');
const { paramsMd, ALPHA, WORK_GITIGNORE, WORK_RULE, WORK_FILES } = require('./fixtures');
const { scanLine, looksSecret, secretFindings } = require('../plugins/kit/scripts/secret-scan');
const { readParams } = require('../plugins/kit/scripts/lib/params');

const scan = (dir, ...args) => runScript('secret-scan.js', { args, cwd: dir });

test('--cached: вебхук Б24 в добавленной строке — код 1, значение замаскировано', () => {
  const dir = gitRepo({ 'a.php': '<?php\n' });
  writeFiles(dir, { 'a.php': "<?php\n$hook = 'https://x.bitrix24.ru/rest/1/abcdef123456/';\n" });
  git(dir, 'add', 'a.php');
  const r = scan(dir, '--cached');
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /a\.php:2: вебхук Битрикс24 — abc…\(12 симв\.\)/);
  assert.doesNotMatch(r.stdout, /abcdef123456/);
});

test('--cached: рабочие файлы kit .kit/inbox.jsonl и .kit/prod.json (Р-93) — запрещённые пути, коммит остановлен', () => {
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd(ALPHA) });
  writeFiles(dir, { '.kit/prod.json': '{ "named": [], "pending": [] }\n', '.kit/inbox.jsonl': '' });
  git(dir, 'add', '-f', '.kit/prod.json', '.kit/inbox.jsonl');
  const r = scan(dir, '--cached');
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, /^ {2}\.kit\/prod\.json: запрещённый путь/m);
  assert.match(r.stdout, /^ {2}\.kit\/inbox\.jsonl: запрещённый путь/m);
});

test('--cached: пароль с цифрами — находка', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { 'cfg.php': "<?php\nreturn ['password' => 'Qw3rty!x9'];\n" });
  git(dir, 'add', 'cfg.php');
  const r = scan(dir, '--cached');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /cfg\.php:2: пароль или токен — Qw3…\(9 симв\.\)/);
});

test('--cached: подписи, переменные и ключ из переменной — не секреты', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { 'lang.php': "<?php\n$MESS['PASSWORD'] = 'Пароль';\n$arr = ['PASSWORD' => 'Пароль', 'token' => $token];\n$url = '?apikey=' . $key;\n" });
  git(dir, 'add', 'lang.php');
  const r = scan(dir, '--cached');
  assert.equal(r.code, 0, r.stdout);
  assert.match(r.stdout, /чисто/);
});

test('--cached: define с паролем — находка; список имён полей через запятую — нет', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, {
    'const.php': "<?php\ndefine('SMTP_PASSWORD', 'Qw3rty!x9');\n",
    'fields.php': "<?php\n$f = array('password', 'login');\n$s = array(\"EMAIL\", \"PASSWORD\", \"CONFIRM_PASSWORD\");\n$t = ['token', 'refresh_token'];\n",
    'ajax.js': "xhr.setRequestHeader('X-Auth-Token', 'application/json');\n",
  });
  git(dir, 'add', 'const.php', 'fields.php', 'ajax.js');
  const r = scan(dir, '--cached', '--', 'const.php');
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.stdout, /const\.php:2: пароль или токен — Qw3…\(9 симв\.\)/);
  const f = scan(dir, '--cached', '--', 'fields.php', 'ajax.js');
  assert.equal(f.code, 0, f.stdout);
  // Через запятую — секрет только значение с цифрой.
  assert.equal(scanLine("define('DB_PASSWORD', 'long_db_password_2026');", []).length, 1);
  assert.equal(scanLine("define('DB_PASSWORD', 'long_db_password');", []).length, 0);
});

test('=>, =, : — значения из латиницы с `_` остаются находкой (регрессия 6.2а)', () => {
  for (const line of [
    "$DBPassword = 'bitrix_secret_db';",
    "$c = ['password' => 'My_Secret_Password'];",
    "$c = ['password' => 'MySecretPassword'];",
    "token: 'oauth_refresh_token_value'",
  ]) {
    assert.equal(scanLine(line, []).length, 1, line);
  }
  assert.equal(scanLine("$MESS['PASSWORD'] = 'Пароль';", []).length, 0);
  assert.equal(scanLine("xhr.setRequestHeader('X-Auth-Token', 'application/json');", []).length, 0);
  assert.equal(scanLine('$s = array("EMAIL", "PASSWORD", "CONFIRM_PASSWORD");', []).length, 0);
  assert.equal(scanLine("define('SMTP_PASSWORD', 'Qw3rty!x9');", []).length, 1);
});

test('в строке проверяются все совпадения: отклонённый список полей не прячет секрет дальше', () => {
  for (const line of [
    '{"fields":["password","password_confirm"],"api_key":"AbC123xyz789"}',
    "$req = array('PASSWORD', 'CONFIRM_PASSWORD'); $cfg = array('token' => 'Secr3tValue123');",
    "$f = ['password' => 'Пароль', 'token' => 'abc123def'];",
    "$f = ['password', 'api_key' => 'Abc123456'];",
  ]) {
    const found = scanLine(line, []);
    assert.equal(found.length, 1, line + ' → ' + JSON.stringify(found));
    assert.match(found[0], /^пароль или токен — /);
  }
  assert.deepEqual(scanLine('$s = array("EMAIL", "PASSWORD", "CONFIRM_PASSWORD");', []), []);
  // По одной находке на шаблон и строку.
  assert.equal(scanLine("$a = ['password' => 'Secr3t111', 'token' => 'Secr3t222'];", []).length, 1);
});

// Стандартный шаблон Битрикса bitrix:sale.order.ajax (v1/template.php:675, v2/template.php:644).
const SOA_MAPS = '<script src="<?=$scheme?>://api-maps.yandex.ru/2.1.50/?apikey=<?=$apiKey?>&load=package.full&lang=<?=$locale?>"></script>';
const REAL_KEY = '0a1b2c3d-4e5f-6789-abcd-ef0123456789';

test('ключ в URL: вывод PHP и подстановки шаблонов — не секрет, настоящий ключ — находка', () => {
  for (const line of [
    SOA_MAPS,
    '?apikey=<?echo $apiKey?>',
    '?api_key={{apiKey}}',
    '?apikey={$arParams.API_KEY}',
    '"?apikey={$this->apiKey}"',
    '?apikey=<%=apiKey%>',
    '?apikey=#API_KEY#&lang=ru',
    '`?apikey=${API_KEY}`',
  ]) {
    assert.deepEqual(scanLine(line, []), [], line);
  }
  const real = '<script src="https://api-maps.yandex.ru/2.1/?apikey=' + REAL_KEY + '&lang=ru_RU"></script>';
  assert.deepEqual(scanLine(real, []), ['ключ в URL — 0a1…(36 симв.)']);
  // Настоящий ключ рядом с выводом PHP в той же строке.
  assert.equal(scanLine('<?=$scheme?>://api-maps.yandex.ru/2.1/?apikey=' + REAL_KEY + '&lang=<?=$locale?>', []).length, 1);
  // `%` в URL — не подстановка: ключ бывает закодирован; `#` без макроса — литерал.
  // Значения склеены, чтобы сам тест не был находкой secret-scan при коммите.
  assert.equal(scanLine('?apikey=' + '%2BAbc123def456', []).length, 1);
  assert.equal(scanLine('?apikey=' + '#Abc123def456', []).length, 1);
  // HTML-экранированный URL: перед `apikey` стоит `;` от `&amp;`.
  assert.equal(scanLine('<script src="https://api-maps.yandex.ru/2.1/?lang=ru_RU&amp;apikey=' + REAL_KEY + '"></script>', []).length, 1);
  assert.deepEqual(scanLine('<script src="/2.1/?lang=ru_RU&amp;apikey=<?=$apiKey?>"></script>', []), []);
});

test('пароль или токен: вывод PHP и подстановки шаблонов — не секрет, литерал — находка', () => {
  for (const line of [
    "'token' => '<?=$token?>'",
    '"token" => "{$arParams[\'TOKEN\']}"',
    "password: '<%=password%>'",
    "'api_key' => '{!!$apiKey!!}'",
    "'PASSWORD' => '#PASSWORD#'",
  ]) {
    assert.deepEqual(scanLine(line, []), [], line);
  }
  for (const v of ['#Qw3rty!x9', '#ADMIN#2026']) {
    assert.equal(scanLine("'password' => '" + v + "'", []).length, 1, v);
  }
});

test('склейка строк после ключа — подстановка, а не секрет; литерал — находка', () => {
  for (const line of [
    // Шаблон сайта на Битриксе: header.php подключает карты Яндекса с ключом из переменной.
    "Asset::getInstance()->addJs('https://api-maps.yandex.ru/2.1/?apikey='.$yandexApiKey.'&lang=ru_RU');",
    "$url = 'https://example.com/?apikey=' . $yandexApiKey . '&lang=ru_RU';",
    '$url = "https://example.com/?token=".$this->token."&lang=ru";',
    "$url = '?apikey='.$arParams['API_KEY'].'&lang=ru';",
    "$url = '?apikey='.Option::get('fileman', 'yandex_map_api_key').'&lang=ru';",
    "$url = '?apikey='.YANDEX_MAPS_KEY.'&lang=ru';",
    "const url = '?apikey='+yandexApiKey+'&lang=ru';",
    "const url = '?apikey=' + yandexApiKey + '&lang=ru';",
    "const url = '?token='+encodeURIComponent(token)+'&lang=ru';",
    'const url = `?apikey=${yandexApiKey}&lang=ru`;',
  ]) {
    assert.deepEqual(scanLine(line, []), [], line);
  }
  // Значения склеены, чтобы сам тест не был находкой secret-scan при коммите.
  assert.deepEqual(scanLine("addJs('https://api-maps.yandex.ru/2.1/?apikey=" + REAL_KEY + "&lang=ru_RU');", []), ['ключ в URL — 0a1…(36 симв.)']);
  assert.equal(scanLine("$c = ['password' => '" + '.Qw3rty!x9' + "'];", []).length, 1, 'точка в начале литерала — не склейка');
  assert.equal(scanLine("$c = ['token' => '" + '+Ab3/xyz9+Q' + "'];", []).length, 1, '«+» в начале base64 — не склейка');
});

test('ключи SERVER_KEY, PRIVATE_KEY, SECRET_KEY и серверный ключ SmartCaptcha (ysc2_) — находки', () => {
  // Значения склеены, чтобы сам тест не был находкой secret-scan при коммите.
  const ysc = 'ysc2_' + 'AbC123dEf456GhI789jKl012MnO345pQr678StU9';
  const pw = 'Qw3rty' + '!x9';
  for (const line of [
    "define('SMARTCAPTCHA_SERVER_KEY', '" + ysc + "');",
    "$c = ['SERVER_KEY' => '" + pw + "'];",
    "$c = ['private_key' => '" + pw + "'];",
    "$c = ['secretKey' => '" + pw + "'];",
    "$c = ['SECRET_KEY' => '" + pw + "'];",
  ]) {
    assert.match(scanLine(line, []).join('\n'), /^пароль или токен — /m, line);
  }
  assert.deepEqual(scanLine("$captcha = '" + ysc + "';", []), ['серверный ключ Яндекс SmartCaptcha — ysc…(45 симв.)']);
  assert.match(scanLine('SMARTCAPTCHA_SERVER_KEY=' + ysc, [], '.env.example').join('\n'), /^пароль или токен \(без кавычек\) — /m);
  assert.equal(scanLine('PRIVATE_KEY=Secr3t123', [], '.env.example').length, 1);
  // Клиентский ключ SmartCaptcha (ysc1_) открыт — он и так стоит в HTML страницы; имя без значения и указатель — не находки.
  assert.deepEqual(scanLine('<div class="smart-captcha" data-sitekey="ysc1_' + 'AbC123dEf456GhI789jKl012MnO345pQr678StU9"></div>', []), []);
  assert.deepEqual(scanLine("$f = ['SERVER_KEY', 'PRIVATE_KEY'];", []), []);
  assert.deepEqual(scanLine('PRIVATE_KEY_FILE=/run/secrets/key', [], '.env.example'), []);
});

test('номер версии или диапазон semver — не секрет: в lock-файле npm ключ бывает именем пакета (с 3.2.4)', () => {
  for (const v of ['^5.2.4', '~1.0.0', '2.0.2', '1.x', '>=1.2.0 <2.0.0', '5.2.4-beta.1', 'npm:pkg@^1.2.3', 'npm:@scope/pkg@~2.0.0', '^1.0.0||^2.0.0', '1.2.3 - 2.3.4']) {
    assert.equal(looksSecret(v), false, v);
  }
  // Пароли и токены — находки; число без точки и дата с ведущим нулём — не версия.
  for (const v of ['Qw3rty12', 'ghp_' + 'AbC123dEf456GhI789jKl012MnO345pQr678', '123456', '12.05.1987', '1.2.3.4']) {
    assert.equal(looksSecret(v), true, v);
  }
  // Значения склеены, чтобы сам тест не был находкой secret-scan при коммите.
  const lock = '{\n  "packages": {\n    "node_modules/x": {\n      "dependencies": {\n'
    + '        "@inquirer/password": "^5.2.4",\n        "node-token": "~1.0.0"\n      }\n    }\n  }\n}\n';
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, {
    'tools/package-lock.json': lock,
    'bad/package-lock.json': '{\n  "password": "Qw3' + 'rty12"\n}\n',
    '.env.example': 'DB_PASSWORD=Sup3r' + 'S3cret9\n',
  });
  const ok = scan(dir, '--files', 'tools/package-lock.json');
  assert.equal(ok.code, 0, ok.stdout);
  const bad = scan(dir, '--files', 'bad/package-lock.json', '.env.example');
  assert.equal(bad.code, 1, bad.stdout);
  assert.match(bad.stdout, /bad\/package-lock\.json:2: пароль или токен — Qw3…\(8 симв\.\)/);
  assert.match(bad.stdout, /\.env\.example:1: пароль или токен \(без кавычек\) — Sup…\(12 симв\.\)/);
});

test('--cached: шаблон sale.order.ajax с картами Яндекса — чисто; настоящий ключ в URL — находка', () => {
  const tpl = 'local/templates/t/components/bitrix/sale.order.ajax/.default/template.php';
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { [tpl]: '<?php $apiKey = $arParams["API_KEY"]; ?>\n' + SOA_MAPS + '\n', 'maps.php': '<script src="https://api-maps.yandex.ru/2.1/?apikey=' + REAL_KEY + '"></script>\n' });
  git(dir, 'add', tpl, 'maps.php');
  const ok = scan(dir, '--cached', '--', tpl);
  assert.equal(ok.code, 0, ok.stdout);
  const r = scan(dir, '--cached', '--', 'maps.php');
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.stdout, /maps\.php:1: ключ в URL — 0a1…\(36 симв\.\)/);
  assert.doesNotMatch(r.stdout, new RegExp(REAL_KEY));
});

test('.env*: KEY=value без кавычек — «пароль или токен (без кавычек)»', () => {
  assert.deepEqual(scanLine('DB_PASSWORD=Secr3t123', [], '.env.example'), ['пароль или токен (без кавычек) — Sec…(9 симв.)']);
  assert.equal(scanLine('export API_KEY=abc123def456', [], 'local/.env.production').length, 1);
  assert.equal(scanLine('DB_PASSWORD="Secr3t123"', [], '.env.example').length, 1, 'кавычки — одна находка, без дубля');
  for (const line of ['DB_PASSWORD=', 'DB_PASSWORD=changeme', '# DB_PASSWORD=Secr3t123', 'DB_HOST=localhost', 'API_TOKEN=${API_TOKEN_FROM_CI}',
    'OAUTH_TOKEN_URL=https://auth.example.com/oauth/token', 'PASSWORD_RESET_URL=/reset-password']) {
    assert.deepEqual(scanLine(line, [], '.env.example'), [], line);
  }
  // Адрес с учётными данными — остаётся находкой, в том числе под ключом …_URL.
  assert.equal(scanLine('SERVICE_TOKEN=https://user:Secr3t123@example.com/', [], '.env.example').length, 1);
  assert.equal(scanLine('SERVICE_TOKEN_URL=https://user:Secr3t123@example.com/', [], '.env.example').length, 1);
  // Решает имя ключа, а не начало значения: секрет, начинающийся с «/», и секретный URL под обычным ключом — находки.
  assert.equal(scanLine('AWS_SECRET_ACCESS_KEY=' + '/wJalrXUtnFEMI/K7MDENG/bPxRfiCY', [], '.env.example').length, 1);
  assert.equal(scanLine('SLACK_TOKEN=' + 'https://hooks.slack.com/services/T000/B000/XXXXXXXX', [], '.env.example').length, 1);
  assert.deepEqual(scanLine('DB_PASSWORD=Secr3t123', [], 'config.txt'), [], 'вне .env*, YAML, INI, conf, TOML шаблон не действует');
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { '.env.example': 'DB_HOST=localhost\nDB_PASSWORD=Secr3t123\n', 'empty/.env.example': 'DB_PASSWORD=\nDB_PASSWORD=changeme\n' });
  const files = scan(dir, '--files', '.env.example', 'empty/.env.example');
  assert.equal(files.code, 1, files.stdout);
  assert.match(files.stdout, /^ {2}\.env\.example:2: пароль или токен \(без кавычек\) — Sec…\(9 симв\.\)$/m);
  assert.doesNotMatch(files.stdout, /empty\/\.env\.example/);
  git(dir, 'add', '.env.example', 'empty/.env.example');
  const cached = scan(dir, '--cached');
  assert.equal(cached.code, 1, cached.stdout);
  assert.match(cached.stdout, /\.env\.example:2: пароль или токен \(без кавычек\)/);
  assert.match(scan(dir, '--all').stdout, /\.env\.example:2: пароль или токен \(без кавычек\)/);
});

test('YAML, INI, conf, TOML: ключ и значение без кавычек — находка (К33)', () => {
  // Значение склеено, чтобы сам тест не был находкой secret-scan при коммите.
  const val = 'hunter' + '2hunter2';
  for (const [file, line] of [
    ['docker-compose.yml', '    POSTGRES_PASSWORD: ' + val],
    ['docker-compose.yml', '      - MYSQL_ROOT_PASSWORD=' + val],
    ['config/app.yaml', 'api_key: ' + val],
    ['php.ini', 'password = ' + val],
    ['db.conf', 'db.secret=' + val],
    ['app.properties', 'auth.token = ' + val],
    ['app.cfg', 'TOKEN=' + val],
    ['config.yml', 'token_url: https://user:' + val + '@db/app'],
  ]) {
    assert.equal(scanLine(line, [], file).length, 1, file + ': ' + line);
  }
  for (const [file, line] of [
    ['docker-compose.yml', '    POSTGRES_PASSWORD: ${DB_PASSWORD}'],
    ['docker-compose.yml', '    POSTGRES_PASSWORD_FILE: /run/secrets/db_password'],
    ['config.yml', 'password: password'],
    ['config.yml', 'password: changeme'],
    ['config.yml', 'token: null'],
    ['config.yml', 'token: !vault |'],
    ['config.yml', 'password: *default'],
    ['config.yml', 'secret: {{ vault_secret }}'],
    ['config.yml', 'password:'],
    ['config.yml', '# password: ' + val],
    ['k8s.yaml', '  secretName: tls-secret-2024'],
    ['notes.txt', 'password: ' + val],
  ]) {
    assert.deepEqual(scanLine(line, [], file), [], file + ': ' + line);
  }
});

test('--cached: добавленная строка «++ …» не подменяет имя файла в диффе (К36)', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { '.env.example': '++ x\nDB_PASSWORD=Secr3t123\n', 'plain.md': '++ item\nтекст\n' });
  git(dir, 'add', '.env.example', 'plain.md');
  const r = scan(dir, '--cached');
  assert.equal(r.code, 1, r.stdout);
  assert.match(r.stdout, /\.env\.example:2: пароль или токен \(без кавычек\)/);
  assert.doesNotMatch(r.stdout, /^ {2}(item|x):/m);
});

test('--cached -- пути: проверяются только переданные', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { 'a.php': "<?php $p = ['password' => 'Secr3tValue'];\n", 'b.php': '<?php echo 1;\n' });
  git(dir, 'add', 'a.php', 'b.php');
  assert.equal(scan(dir, '--cached', '--', 'b.php').code, 0);
  assert.equal(scan(dir, '--cached', '--', 'a.php').code, 1);
});

test('шаблоны из параметра «Секреты»; строка параметров в CLAUDE.md не считается', () => {
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd(ALPHA) });
  writeFiles(dir, { 'api.php': '<?php\n$c = ["API_KEY" => "k-123456"];\n' });
  git(dir, 'add', 'api.php');
  const r = scan(dir, '--cached');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /api\.php:2: шаблон «"API_KEY" =>»/);
  const all = scan(dir, '--all');
  assert.doesNotMatch(all.stdout, /CLAUDE\.md/);
});

test('запрещённые пути: базовые и из параметра «Не коммитить» с исключением', () => {
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd(ALPHA) });
  writeFiles(dir, { 'bitrix/.settings.php': '<?php return [];\n', 'local/x.php.back1': 'x', 'upload/docs/a.txt': 'ok', 'upload/iblock/b.txt': 'b' });
  const r = scan(dir, '--files', 'bitrix/.settings.php', 'local/x.php.back1', 'upload/docs/a.txt', 'upload/iblock/b.txt');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /bitrix\/\.settings\.php: запрещённый путь/);
  assert.match(r.stdout, /local\/x\.php\.back1: запрещённый путь \(\*\.back\*\)/);
  assert.match(r.stdout, /upload\/iblock\/b\.txt: запрещённый путь \(upload\/ \(кроме upload\/docs\/\)\)/);
  assert.doesNotMatch(r.stdout, /upload\/docs\/a\.txt/);
});

test('--paths: только запрещённые пути — файлы не читаются и могут не существовать (К40)', () => {
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd(ALPHA) });
  // Ни одного из этих файлов на диске нет: режим смотрит только на пути.
  const bad = scan(dir, '--paths', '--', '.env', 'local/x.php.back1', 'upload/iblock/b.txt', 'kit-exec.php', '.kit/visual/a.png', '.kit/inbox.jsonl', '.kit/prod.json', 'ok.php');
  assert.equal(bad.code, 1, bad.stdout);
  for (const p of ['\\.env', 'local\\/x\\.php\\.back1', 'upload\\/iblock\\/b\\.txt', 'kit-exec\\.php', '\\.kit\\/visual\\/a\\.png', '\\.kit\\/inbox\\.jsonl', '\\.kit\\/prod\\.json']) {
    assert.match(bad.stdout, new RegExp('^ {2}' + p + ': запрещённый путь', 'm'), p);
  }
  assert.doesNotMatch(bad.stdout, /ok\.php/);
  const ok = scan(dir, '--paths', '.env.example', 'local/templates/t/components/bitrix/a.php', 'upload/docs/a.txt', 'sub/kit-exec.php');
  assert.equal(ok.code, 0, ok.stdout);
  assert.match(ok.stdout, /чисто \(файлов: 4\)/);
  // Содержимое не проверяется: строка с паролем в существующем файле — не находка режима --paths.
  writeFiles(dir, { 'cfg.php': "<?php return ['password' => '" + 'Qw3rty' + "!x9'];\n" });
  assert.equal(scan(dir, '--paths', 'cfg.php').code, 0);
  assert.equal(scan(dir, '--paths').code, 2, 'без путей — код 2');
  assert.equal(scan(dir, '--paths', '--').code, 2, 'только «--» — код 2');
});

test('--paths: .settings.php модулей коммитится, .settings.php ядра, вложенный и .settings_extra.php — нет (с 3.2.3)', () => {
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd({ 'Не коммитить': '—' }) });
  const ok = scan(dir, '--paths', 'bitrix/modules/vendor.shop/.settings.php', 'local/modules/vendor.mod/.settings.php');
  assert.equal(ok.code, 0, ok.stdout);
  const bad = ['bitrix/.settings.php', 'local/.settings.php', 'local/php_interface/.settings.php', 'bitrix/modules/x/install/.settings.php',
    'bitrix/modules/x/.settings_extra.php'];
  const r = scan(dir, '--paths', ...bad);
  assert.equal(r.code, 1, r.stdout);
  for (const p of bad) assert.match(r.stdout, new RegExp('^ {2}' + p.replace(/[./]/g, '\\$&') + ': запрещённый путь', 'm'), p);
  // рабочий модуль в bitrix/ — вместе с «Не коммитить» проекта (bitrix/ кроме модулей студии)
  const work = gitRepo({ '.claude/CLAUDE.md': paramsMd({ 'Не коммитить': 'bitrix/ (кроме bitrix/modules/vendor.*, bitrix/components/vendor), upload/ (кроме upload/docs/), *.back*' }) });
  const w = scan(work, '--paths', 'bitrix/modules/vendor.shop/.settings.php');
  assert.equal(w.code, 0, w.stdout);
  assert.equal(scan(work, '--paths', 'bitrix/.settings.php').code, 1);
});

test('--paths: папка — каждый файл, который из неё возьмёт git; «-» — пути из stdin (с 3.2.0)', () => {
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd({ 'Не коммитить': WORK_RULE }), '.gitignore': WORK_GITIGNORE });
  writeFiles(dir, WORK_FILES);
  const ok = scan(dir, '--paths', '--', 'bitrix');
  assert.equal(ok.code, 0, ok.stdout);
  assert.match(ok.stdout, /чисто \(файлов: 2\)/, 'ядро .gitignore не пускает — в проверке только рабочие файлы');
  assert.equal(scan(dir, '--paths', 'bitrix/').code, 0, 'и со слешем');
  writeFiles(dir, { 'bitrix/templates/theme/_a.php.back1': 'старый' });
  const bad = scan(dir, '--paths', 'bitrix');
  assert.equal(bad.code, 1, bad.stdout);
  assert.match(bad.stdout, /^ {2}bitrix\/templates\/theme\/_a\.php\.back1: запрещённый путь \(\*\.back\*\)$/m);
  assert.doesNotMatch(bad.stdout, /^ {2}bitrix: /m, 'сама папка не находка');
  const stdin = runScript('secret-scan.js', { args: ['--paths', '-'], input: 'bitrix/templates/theme/a.php\r\n.idea/x.xml\n', cwd: dir });
  assert.equal(stdin.code, 1, stdin.stdout);
  assert.match(stdin.stdout, /^ {2}\.idea\/x\.xml: запрещённый путь/m);
  assert.doesNotMatch(stdin.stdout, /theme\/a\.php/);
  // папка без изменений (всё закоммичено или игнорируется) — так и сказано, а не голое «файлов: 0» (с 3.2.1)
  git(dir, 'rm', '-q', '--cached', '--ignore-unmatch', 'bitrix/templates/theme/_a.php.back1');
  require('fs').unlinkSync(path.join(dir, 'bitrix/templates/theme/_a.php.back1'));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', '41.2: рабочие папки');
  const idle = scan(dir, '--paths', 'bitrix', 'a.php');
  assert.equal(idle.code, 0, idle.stdout);
  assert.match(idle.stdout, /чисто \(файлов: 1\); в папках bitrix изменений к коммиту нет — всё закоммичено или игнорируется \.gitignore/);
});

test('снимки docs/visual — базовый запрет (от корня проекта)', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { 'docs/visual/before/admin/desktop/home.txt': 'x', 'docs/visualize.md': 'x', 'local/docs/visual/a.txt': 'x' });
  const r = scan(dir, '--files', 'docs/visual/before/admin/desktop/home.txt', 'docs/visualize.md', 'local/docs/visual/a.txt');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /docs\/visual\/before\/admin\/desktop\/home\.txt: запрещённый путь \(docs\/visual\)/);
  assert.doesNotMatch(r.stdout, /visualize|local\/docs/);
});

test('снимки .kit/visual — базовый запрет; остальная .kit — нет', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { '.kit/visual/before/admin/desktop/home.txt': 'x', '.kit/progress.md': '# журнал', '.kit/work/plan.md': 'план' });
  const r = scan(dir, '--files', '.kit/visual/before/admin/desktop/home.txt', '.kit/progress.md', '.kit/work/plan.md');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /\.kit\/visual\/before\/admin\/desktop\/home\.txt: запрещённый путь \(\.kit\/visual\)/);
  assert.doesNotMatch(r.stdout, /progress\.md|plan\.md/);
});

test('secret-scan: .kit/inbox.jsonl, .kit/prod.json, .kit/visual/a.png не сканируются (запрещённые пути); .kit/work/a.md - сканируется', () => {
  const dir = gitRepo({ 'x.txt': '' });
  const local = ['.kit/inbox.jsonl', '.kit/prod.json', '.kit/visual/a.png'];
  writeFiles(dir, { '.kit/inbox.jsonl': '', '.kit/prod.json': '{}\n', '.kit/visual/a.png': 'png', '.kit/work/a.md': "password = '" + 'Qw3rty' + "!x9'\n" });
  const r = scan(dir, '--files', ...local, '.kit/work/a.md');
  assert.equal(r.code, 1, r.stdout);
  for (const p of local) assert.match(r.stdout, new RegExp('^ {2}' + p.replace(/[./]/g, '\\$&') + ': запрещённый путь', 'm'), p);
  assert.match(r.stdout, /^ {2}\.kit\/work\/a\.md:1: пароль или токен/m, 'документы .kit сканируются');
  assert.doesNotMatch(r.stdout, /a\.md: запрещённый путь/);
});

test('kit-exec.php (файл-канал /kit:server) — базовый запрет только в корне проекта', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { 'kit-exec.php': '<?php\n', 'local/kit-exec.php': '<?php\n', 'kit-exec.php.md': 'x', 'my-kit-exec.php': '<?php\n' });
  const r = scan(dir, '--files', 'kit-exec.php', 'local/kit-exec.php', 'kit-exec.php.md', 'my-kit-exec.php');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /^\s+kit-exec\.php: запрещённый путь \(\/kit-exec\.php\)/m);
  assert.doesNotMatch(r.stdout, /local\/kit-exec|kit-exec\.php\.md|my-kit-exec/);
});

test('.env.example — не запрещённый путь, .env и .env.local — запрещённые', () => {
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { '.env.example': 'DB_PASSWORD=\n', '.env.local': 'X=1\n', '.env': 'X=1\n' });
  const r = scan(dir, '--files', '.env.example', '.env.local', '.env');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /\.env\.local: запрещённый путь/);
  assert.match(r.stdout, /\n  \.env: запрещённый путь/);
  assert.doesNotMatch(r.stdout, /^ {2}\.env\.example:/m);
  assert.equal(scan(dir, '--files', '.env.example').code, 0);
});

test('«Не коммитить: bitrix/» не ловит копии шаблонов в local/templates/…/components/bitrix/', () => {
  const tpl = 'local/templates/t/components/bitrix/news.list/.default/template.php';
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd(ALPHA) });
  writeFiles(dir, { [tpl]: '<?php echo $arResult["NAME"];\n', 'local/components/my/upload/class.php': '<?php\n' });
  const r = scan(dir, '--files', tpl, 'local/components/my/upload/class.php');
  assert.equal(r.code, 0, r.stdout);
  git(dir, 'add', 'local');
  const cached = scan(dir, '--cached', '--', tpl);
  assert.equal(cached.code, 0, cached.stdout);
});

test('--all: чистый репозиторий — код 0; приватный ключ найден, бинарный файл пропущен', () => {
  const clean = gitRepo({ 'a.php': '<?php echo 1;\n' });
  const ok = scan(clean, '--all');
  assert.equal(ok.code, 0);
  assert.match(ok.stdout, /чисто \(файлов: 1\)/);
  const dir = gitRepo({ 'x.txt': '' });
  writeFiles(dir, { 'k.pem.txt': '-----BEGIN RSA PRIVATE KEY-----\nMIIE\n', 'img.bin': Buffer.from([0, 1, 2, 45, 45, 45]) });
  const r = scan(dir, '--all');
  assert.equal(r.code, 1);
  assert.match(r.stdout, /k\.pem\.txt:1: приватный ключ/);
  assert.doesNotMatch(r.stdout, /img\.bin/);
});

test('без режима — код 2 и подсказка', () => {
  const r = scan(gitRepo({ 'a.txt': '' }));
  assert.equal(r.code, 2);
  assert.match(r.stderr, /Использование/);
});

test('--history: секрет удалён из файлов, но остался в истории — находка с хешем; путь из «Не коммитить» в истории — находка', () => {
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd({ 'Не коммитить': 'bitrix/' }), 'a.php': '<?php\n' });
  // Вебхук собирается из двух частей: целиком в исходнике теста его нашёл бы secret-scan при коммите шага.
  writeFiles(dir, {
    'a.php': "<?php\n$hook = 'https://x.bitrix24.ru/rest/1/" + "abcdef123456/';\n",
    'bitrix/php_interface/init.php': '<?php\n',
  });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', '1.1: секрет');
  const bad = git(dir, 'rev-parse', 'HEAD').trim().slice(0, 7);
  writeFiles(dir, { 'a.php': '<?php\n' });
  git(dir, 'rm', '-q', '-r', 'bitrix');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', '1.2: убрал');
  assert.equal(scan(dir, '--all').code, 0, 'в текущих файлах секрета уже нет');
  const r = scan(dir, '--history');
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.ok(r.stdout.includes(bad + ': a.php:2: вебхук Битрикс24 — abc…(12 симв.)'), r.stdout);
  assert.match(r.stdout, /bitrix\/php_interface\/init\.php: запрещённый путь \(bitrix\/\)/);
  assert.doesNotMatch(r.stdout, /abcdef123456/);
});

test('--history: чистая история — код 0 и число коммитов; не git — код 2', () => {
  const dir = gitRepo({ 'a.php': '<?php\n' });
  writeFiles(dir, { 'b.php': '<?php\n' });
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', '1.1');
  const r = scan(dir, '--history');
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /secret-scan: чисто \(коммитов: 2, файлов: 2\)/);
  // GIT_CEILING_DIRECTORIES — чтобы временная папка не оказалась «внутри» чужого репозитория выше по дереву.
  const notGit = makeProject({ 'a.php': '' });
  const n = runScript('secret-scan.js', { args: ['--history'], cwd: notGit, env: { GIT_CEILING_DIRECTORIES: path.dirname(notGit) } });
  assert.equal(n.code, 2, n.stdout + n.stderr);
});

test('--history: коммит, который не удалось прочитать (огромный), — находка с хешем, а не ошибка запуска (К45)', () => {
  const dir = gitRepo({ 'a.php': '<?php\n' + 'echo 1;\n'.repeat(50) });
  const first = git(dir, 'rev-parse', 'HEAD').trim().slice(0, 7);
  // Настоящий случай — первый коммит «копия сайта с ядром» на сотни мегабайт; в тесте вывод git show урезан.
  const r = runScript('secret-scan.js', { args: ['--history'], cwd: dir, env: { KIT_SCAN_SHOW_MAX_BUFFER: '100' } });
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(r.stdout, new RegExp(first + ': коммит слишком большой для проверки'));
});

test('--paths: абсолютный путь внутри проекта — как относительный: под «Не коммитить» код 1, папка раскрывается по git status (47.8в)', () => {
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd({ 'Не коммитить': 'upload/ (кроме upload/docs/)' }) });
  writeFiles(dir, { 'upload/iblock/x.jpg': 'jpg', 'upload/docs/a.txt': 'a' });
  const rel = scan(dir, '--paths', '--', 'upload/iblock/x.jpg');
  assert.equal(rel.code, 1, rel.stdout);
  for (const abs of [path.join(dir, 'upload', 'iblock', 'x.jpg'), dir.replace(/\\/g, '/') + '/upload/iblock/x.jpg']) {
    const r = scan(dir, '--paths', '--', abs);
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stdout, /^ {2}upload\/iblock\/x\.jpg: запрещённый путь \(upload\/ \(кроме upload\/docs\/\)\)$/m);
  }
  const folder = scan(dir, '--paths', '--', path.join(dir, 'upload'));
  assert.equal(folder.code, 1, folder.stdout);
  assert.match(folder.stdout, /^ {2}upload\/iblock\/x\.jpg: запрещённый путь/m);
  assert.doesNotMatch(folder.stdout, /upload\/docs\/a\.txt/);
  assert.equal(scan(dir, '--paths', '--', path.join(dir, 'upload', 'docs', 'a.txt')).code, 0, 'исключение «кроме» — и для абсолютного');
});

// ---- secretFindings: проверка скачанного с сервера (prod-sync.js, 48.7) --------------------------------------------------
// Пароль собран из частей: литерал в файле теста остановил бы проверку секретов при коммите.
const PASS = ['Qw3', 'rty!x9'].join('');
const PASS_LINE = "return ['password' => '" + PASS + "'];";

test('secretFindings: новый файл — все строки; строки, бывшие в HEAD-версии, — не находка; значения замаскированы', () => {
  assert.deepEqual(secretFindings(Buffer.from('<?php\n' + PASS_LINE + '\n'), null, 'cfg.php'), ['cfg.php:2: пароль или токен — Qw3…(9 симв.)']);
  const head = '<?php\n' + PASS_LINE + '\n';
  // строка уже в HEAD (CRLF и LF — одна строка), новая строка без секрета — чисто
  assert.deepEqual(secretFindings('<?php\r\n// правка\r\n' + PASS_LINE + '\r\n', head, 'cfg.php'), []);
  const token = "$t = ['token' => '" + ['Secr3t', 'Value123'].join('') + "'];";
  const found = secretFindings(Buffer.from(head + token + '\n'), Buffer.from(head), 'cfg.php');
  assert.deepEqual(found, ['cfg.php:3: пароль или токен — Sec…(14 симв.)']);
  assert.ok(!found.join('\n').includes(PASS) && !found.join('\n').includes('Value123'), 'значения не в находках');
  // доп. шаблоны «Секреты» — параметром; правило без кавычек — по имени файла (rel), как у --cached
  assert.deepEqual(secretFindings("$k = 'ZZTEST-777';\n", null, 'k.php', ['ZZTEST-']), ['k.php:1: шаблон «ZZTEST-» — 777…(5 симв.)']);
  assert.deepEqual(secretFindings("$k = 'ZZTEST-777';\n", null, 'k.php'), []);
  assert.deepEqual(secretFindings('DB_PASSWORD=Secr3t123\n', null, '.env.example'), ['.env.example:1: пароль или токен (без кавычек) — Sec…(9 симв.)']);
  assert.deepEqual(secretFindings('DB_PASSWORD=Secr3t123\n', null, 'notes.txt'), []);
  assert.deepEqual(secretFindings('', null, 'empty.php'), []);
});

test('secretFindings: двоичное (NUL в первых 8000 байтах скачанной или HEAD-версии) — без проверки, как у git diff в --cached', () => {
  const text = Buffer.from('<?php\n' + PASS_LINE + '\n');
  assert.deepEqual(secretFindings(Buffer.concat([Buffer.from([0, 1, 10]), text]), null, 'x.bin'), []);
  assert.deepEqual(secretFindings(text, Buffer.from([0, 1, 2]), 'x.bin'), []);
  // NUL дальше 8000 байт — текст: проверяется
  const late = Buffer.concat([text, Buffer.alloc(8000, 32), Buffer.from([0])]);
  assert.equal(secretFindings(late, null, 'x.php').length, 1);
});

test('secretFindings — те же находки, что secret-scan.js --cached у kit-commit.js (доп. правила «Секреты» проекта)', () => {
  const head = '<?php\n' + PASS_LINE + "\n$u = 'x';\n";
  const next = '<?php\n' + PASS_LINE + "\n$u = '?apikey=' . $k;\n$c = [\"API_KEY\" => \"k-123456\"];\n$hook = 'https://x.bitrix24.ru/rest/1/" + "abcdef123456/';\n";
  const dir = gitRepo({ '.claude/CLAUDE.md': paramsMd(ALPHA), 'cfg.php': head });
  writeFiles(dir, { 'cfg.php': next });
  git(dir, 'add', 'cfg.php');
  const r = scan(dir, '--cached', '--', 'cfg.php');
  assert.equal(r.code, 1, r.stdout);
  const cached = r.stdout.split('\n').slice(1).map((l) => l.trim()).filter(Boolean);
  assert.ok(cached.length >= 3, r.stdout);
  assert.deepEqual(secretFindings(Buffer.from(next), Buffer.from(head), 'cfg.php', readParams(dir).list('Секреты')), cached);
});

test('secretFindings (Р-59): строка с секретом из HEAD, повторённая или перенесённая, — находка, как у --cached; та же строка без изменений — нет', () => {
  const head = '<?php\n' + PASS_LINE + "\n$a = 1;\n";
  const same = '<?php\n' + PASS_LINE + "\n$a = 2;\n";
  const cases = [
    ['повтор строки', head + '// копия\n' + PASS_LINE + '\n', true],
    ['перенос строки', "<?php\n$a = 1;\n" + PASS_LINE + '\n', true],
    ['строка из HEAD без изменений', same, false],
    ['то же с CRLF (kit-проект: core.autocrlf=input)', same.split('\n').join('\r\n'), false],
  ];
  const dir = gitRepo({ 'cfg.php': head });
  for (const [name, next, found] of cases) {
    writeFiles(dir, { 'cfg.php': next });
    git(dir, '-c', 'core.autocrlf=input', 'add', 'cfg.php');
    const r = scan(dir, '--cached', '--', 'cfg.php');
    const cached = r.code === 1 ? r.stdout.split('\n').slice(1).map((l) => l.trim()).filter(Boolean) : [];
    const mine = secretFindings(Buffer.from(next), Buffer.from(head), 'cfg.php');
    assert.deepEqual(mine, cached, name + '\n' + r.stdout);
    assert.equal(mine.length > 0, found, name);
  }
});
