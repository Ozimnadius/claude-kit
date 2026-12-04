// Снимок структуры и настроек базы сайта на 1С-Битрикс для db-snapshot.js (/kit:db): сайты и шаблоны, типы инфоблоков,
// инфоблоки (поля, права, свойства, значения списков), HL-блоки, пользовательские поля, настройки модулей, почтовые события
// и шаблоны, агенты, группы, справочники магазина. Без данных: элементов, пользователей, заказов, счётчиков.
// Только чтение, ничего не меняет. Запуск - только db-snapshot.js через remote-php.js (SSH, режим bitrix). Без открывающего тега PHP.
// Печатает один JSON (только ASCII: \uXXXX, < как <) между строками KIT-DB-JSON-BEGIN и KIT-DB-JSON-END.
// Раздел, упавший с ошибкой, не валит снимок: его ключа нет, текст ошибки - в errors[раздел].

$kitDbConn = \Bitrix\Main\Application::getConnection();
// Все строки запроса; ошибка SQL - исключение (раздел попадёт в errors).
$kitDbQ = function ($sql) use ($kitDbConn) {
    $out = [];
    $res = $kitDbConn->query($sql);
    while ($row = $res->fetch()) {
        $out[] = $row;
    }
    return $out;
};
$kitDbHas = function ($table) use ($kitDbConn) {
    return (bool) $kitDbConn->isTableExists($table);
};
$kitDbInstalled = function ($module) {
    return \Bitrix\Main\ModuleManager::isModuleInstalled($module);
};
// Только перечисленные ключи, которые есть в строке.
$kitDbPick = function (array $row, array $keys) {
    $out = [];
    foreach ($keys as $k) {
        if (array_key_exists($k, $row)) {
            $out[$k] = $row[$k];
        }
    }
    return $out;
};
// Строки подписей → { язык: строка без столбцов связи }.
$kitDbLang = function (array $rows, $linkKey, $langKey, array $drop = []) {
    $out = [];
    foreach ($rows as $r) {
        $id = (string) $r[$linkKey];
        $lang = (string) $r[$langKey];
        foreach (array_merge([$linkKey, $langKey], $drop) as $k) {
            unset($r[$k]);
        }
        $out[$id][$lang] = $r;
    }
    return $out;
};

$kitDbSections = [
    'sites' => function () use ($kitDbQ, $kitDbHas) {
        $domains = [];
        foreach ($kitDbQ('SELECT LID, DOMAIN FROM b_lang_domain') as $d) {
            $domains[$d['LID']][] = $d['DOMAIN'];
        }
        $templates = [];
        foreach ($kitDbQ('SELECT SITE_ID, `CONDITION`, SORT, TEMPLATE FROM b_site_template ORDER BY SORT, ID') as $t) {
            $templates[$t['SITE_ID']][] = ['CONDITION' => $t['CONDITION'], 'SORT' => $t['SORT'], 'TEMPLATE' => $t['TEMPLATE']];
        }
        $cultures = [];
        if ($kitDbHas('b_culture')) {
            foreach ($kitDbQ('SELECT * FROM b_culture') as $c) {
                $cultures[$c['ID']] = $c;
            }
        }
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_lang ORDER BY SORT, LID') as $s) {
            $list = isset($domains[$s['LID']]) ? $domains[$s['LID']] : [];
            sort($list);
            $s['DOMAINS'] = $list;
            $s['TEMPLATES'] = isset($templates[$s['LID']]) ? $templates[$s['LID']] : [];
            if (!empty($s['CULTURE_ID']) && isset($cultures[$s['CULTURE_ID']])) {
                $s['CULTURE'] = $cultures[$s['CULTURE_ID']];
            }
            $out[] = $s;
        }
        return $out;
    },
    'iblockTypes' => function () use ($kitDbQ, $kitDbInstalled, $kitDbLang) {
        if (!$kitDbInstalled('iblock')) {
            return [];
        }
        $lang = $kitDbLang($kitDbQ('SELECT * FROM b_iblock_type_lang'), 'IBLOCK_TYPE_ID', 'LID', ['ID']);
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_iblock_type ORDER BY ID') as $t) {
            $t['LANG'] = isset($lang[$t['ID']]) ? $lang[$t['ID']] : [];
            $out[] = $t;
        }
        return $out;
    },
    'iblocks' => function () use ($kitDbQ, $kitDbInstalled) {
        if (!$kitDbInstalled('iblock')) {
            return [];
        }
        if (!\Bitrix\Main\Loader::includeModule('iblock')) {
            throw new \Exception('модуль iblock не подключился');
        }
        $sites = [];
        foreach ($kitDbQ('SELECT IBLOCK_ID, SITE_ID FROM b_iblock_site') as $r) {
            $sites[$r['IBLOCK_ID']][] = $r['SITE_ID'];
        }
        $enums = [];
        foreach ($kitDbQ('SELECT ID, PROPERTY_ID, VALUE, DEF, SORT, XML_ID FROM b_iblock_property_enum ORDER BY SORT, ID') as $e) {
            $pid = $e['PROPERTY_ID'];
            unset($e['PROPERTY_ID']);
            $enums[$pid][] = $e;
        }
        $props = [];
        foreach ($kitDbQ('SELECT * FROM b_iblock_property ORDER BY SORT, ID') as $p) {
            if ($p['PROPERTY_TYPE'] === 'L') {
                $p['ENUMS'] = isset($enums[$p['ID']]) ? $enums[$p['ID']] : [];
            }
            $props[$p['IBLOCK_ID']][] = $p;
        }
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_iblock ORDER BY ID') as $ib) {
            $id = (int) $ib['ID'];
            $list = isset($sites[$ib['ID']]) ? $sites[$ib['ID']] : [];
            sort($list);
            $ib['SITES'] = $list;
            $ib['FIELDS'] = \CIBlock::GetFields($id);
            $rights = \CIBlock::GetGroupPermissions($id);
            ksort($rights);
            $ib['RIGHTS'] = (object) $rights;
            $ib['MESSAGES'] = \CIBlock::GetMessages($id);
            $ib['PROPERTIES'] = isset($props[$ib['ID']]) ? $props[$ib['ID']] : [];
            $out[] = $ib;
        }
        return $out;
    },
    'hlblocks' => function () use ($kitDbQ, $kitDbHas, $kitDbInstalled) {
        if (!$kitDbInstalled('highloadblock')) {
            return [];
        }
        $lang = [];
        if ($kitDbHas('b_hlblock_entity_lang')) {
            foreach ($kitDbQ('SELECT ID, LID, NAME FROM b_hlblock_entity_lang') as $l) {
                $lang[$l['ID']][$l['LID']] = $l['NAME'];
            }
        }
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_hlblock_entity ORDER BY ID') as $h) {
            $h['LANG'] = isset($lang[$h['ID']]) ? $lang[$h['ID']] : [];
            $out[] = $h;
        }
        return $out;
    },
    'userFields' => function () use ($kitDbQ, $kitDbHas, $kitDbLang) {
        $lang = $kitDbHas('b_user_field_lang')
            ? $kitDbLang($kitDbQ('SELECT * FROM b_user_field_lang'), 'USER_FIELD_ID', 'LANGUAGE_ID', ['ID'])
            : [];
        $enums = [];
        if ($kitDbHas('b_user_field_enum')) {
            foreach ($kitDbQ('SELECT ID, USER_FIELD_ID, VALUE, DEF, SORT, XML_ID FROM b_user_field_enum ORDER BY SORT, ID') as $e) {
                $fid = $e['USER_FIELD_ID'];
                unset($e['USER_FIELD_ID']);
                $enums[$fid][] = $e;
            }
        }
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_user_field ORDER BY ENTITY_ID, SORT, ID') as $f) {
            $f['LANG'] = isset($lang[$f['ID']]) ? $lang[$f['ID']] : [];
            if ($f['USER_TYPE_ID'] === 'enumeration') {
                $f['ENUMS'] = isset($enums[$f['ID']]) ? $enums[$f['ID']] : [];
            }
            $out[] = $f;
        }
        return $out;
    },
    'options' => function () use ($kitDbQ, $kitDbHas) {
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_option') as $o) {
            $out[] = ['MODULE_ID' => $o['MODULE_ID'], 'SITE_ID' => isset($o['SITE_ID']) ? (string) $o['SITE_ID'] : '', 'NAME' => $o['NAME'], 'VALUE' => $o['VALUE']];
        }
        if ($kitDbHas('b_option_site')) {
            foreach ($kitDbQ('SELECT * FROM b_option_site') as $o) {
                $out[] = ['MODULE_ID' => $o['MODULE_ID'], 'SITE_ID' => (string) $o['SITE_ID'], 'NAME' => $o['NAME'], 'VALUE' => $o['VALUE']];
            }
        }
        return $out;
    },
    'mail' => function () use ($kitDbQ, $kitDbHas) {
        $sites = [];
        if ($kitDbHas('b_event_message_site')) {
            foreach ($kitDbQ('SELECT EVENT_MESSAGE_ID, SITE_ID FROM b_event_message_site') as $r) {
                $sites[$r['EVENT_MESSAGE_ID']][] = $r['SITE_ID'];
            }
        }
        $messages = [];
        foreach ($kitDbQ('SELECT * FROM b_event_message ORDER BY EVENT_NAME, ID') as $m) {
            $list = isset($sites[$m['ID']]) ? $sites[$m['ID']] : [];
            sort($list);
            $m['SITES'] = $list;
            $messages[] = $m;
        }
        return ['types' => $kitDbQ('SELECT * FROM b_event_type ORDER BY EVENT_NAME, ID'), 'messages' => $messages];
    },
    'agents' => function () use ($kitDbQ) {
        return $kitDbQ('SELECT MODULE_ID, NAME, ACTIVE, AGENT_INTERVAL, IS_PERIOD, SORT FROM b_agent ORDER BY MODULE_ID, NAME');
    },
    'groups' => function () use ($kitDbQ) {
        return $kitDbQ('SELECT * FROM b_group ORDER BY ID');
    },
];

// Справочники магазина - только при установленных sale и catalog; каждый - отдельным разделом «sale.<ключ>».
$kitDbSale = [
    'priceTypes' => function () use ($kitDbQ, $kitDbLang) {
        $lang = $kitDbLang($kitDbQ('SELECT * FROM b_catalog_group_lang'), 'CATALOG_GROUP_ID', 'LANG', ['ID']);
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_catalog_group ORDER BY ID') as $g) {
            unset($g['DATE_CREATE'], $g['MODIFIED_BY'], $g['CREATED_BY']);
            $g['LANG'] = isset($lang[$g['ID']]) ? $lang[$g['ID']] : [];
            $out[] = $g;
        }
        return $out;
    },
    'currencies' => function () use ($kitDbQ, $kitDbLang) {
        $lang = $kitDbLang($kitDbQ('SELECT * FROM b_catalog_currency_lang'), 'CURRENCY', 'LID', ['DATE_UPDATE', 'DATE_CREATE', 'MODIFIED_BY', 'CREATED_BY']);
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_catalog_currency ORDER BY SORT, CURRENCY') as $c) {
            unset($c['DATE_UPDATE'], $c['DATE_CREATE'], $c['MODIFIED_BY'], $c['CREATED_BY'], $c['CURRENT_BASE_RATE']);
            $c['LANG'] = isset($lang[$c['CURRENCY']]) ? $lang[$c['CURRENCY']] : [];
            $out[] = $c;
        }
        return $out;
    },
    'statuses' => function () use ($kitDbQ, $kitDbLang) {
        $lang = $kitDbLang($kitDbQ('SELECT * FROM b_sale_status_lang'), 'STATUS_ID', 'LID', ['ID']);
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_sale_status ORDER BY SORT, ID') as $s) {
            $s['LANG'] = isset($lang[$s['ID']]) ? $lang[$s['ID']] : [];
            $out[] = $s;
        }
        return $out;
    },
    'personTypes' => function () use ($kitDbQ, $kitDbHas) {
        $sites = [];
        if ($kitDbHas('b_sale_person_type_site')) {
            foreach ($kitDbQ('SELECT PERSON_TYPE_ID, SITE_ID FROM b_sale_person_type_site') as $r) {
                $sites[$r['PERSON_TYPE_ID']][] = $r['SITE_ID'];
            }
        }
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_sale_person_type ORDER BY SORT, ID') as $p) {
            $list = isset($sites[$p['ID']]) ? $sites[$p['ID']] : [];
            sort($list);
            $p['SITES'] = $list;
            $out[] = $p;
        }
        return $out;
    },
    'orderProps' => function () use ($kitDbQ) {
        return $kitDbQ('SELECT * FROM b_sale_order_props ORDER BY PERSON_TYPE_ID, SORT, ID');
    },
    'deliveries' => function () use ($kitDbQ, $kitDbPick) {
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_sale_delivery_srv ORDER BY SORT, ID') as $d) {
            $out[] = $kitDbPick($d, ['ID', 'CODE', 'PARENT_ID', 'NAME', 'ACTIVE', 'SORT', 'CLASS_NAME', 'CURRENCY', 'XML_ID']);
        }
        return $out;
    },
    'paySystems' => function () use ($kitDbQ, $kitDbPick) {
        $out = [];
        foreach ($kitDbQ('SELECT * FROM b_sale_pay_system_action ORDER BY SORT, ID') as $p) {
            $out[] = $kitDbPick($p, ['ID', 'PAY_SYSTEM_ID', 'NAME', 'PSA_NAME', 'CODE', 'ACTIVE', 'SORT', 'ACTION_FILE',
                'ENTITY_REGISTRY_TYPE', 'XML_ID', 'IS_CASH', 'CAN_PRINT_CHECK']);
        }
        return $out;
    },
];

$kitDbUtf = defined('BX_UTF') && BX_UTF;
$kitDbCharset = $kitDbUtf ? 'UTF-8' : (defined('SITE_CHARSET') ? SITE_CHARSET : 'windows-1251');
// Сайт не в UTF-8 - строки (и ключи) в UTF-8 до json_encode.
$kitDbConv = function ($v) use (&$kitDbConv, $kitDbCharset) {
    if (is_array($v)) {
        $out = [];
        foreach ($v as $k => $x) {
            $out[is_string($k) ? \Bitrix\Main\Text\Encoding::convertEncoding($k, $kitDbCharset, 'UTF-8') : $k] = $kitDbConv($x);
        }
        return $out;
    }
    if (is_object($v)) {
        return (object) $kitDbConv((array) $v);
    }
    return is_string($v) ? \Bitrix\Main\Text\Encoding::convertEncoding($v, $kitDbCharset, 'UTF-8') : $v;
};

$kitDbSnap = ['version' => 1, 'charset' => $kitDbCharset];
$kitDbErrors = [];
foreach ($kitDbSections as $kitDbName => $kitDbFn) {
    try {
        $kitDbSnap[$kitDbName] = $kitDbFn();
    } catch (\Throwable $e) {
        $kitDbErrors[$kitDbName] = $e->getMessage();
    }
}
if ($kitDbInstalled('sale') && $kitDbInstalled('catalog')) {
    $kitDbSnap['sale'] = [];
    foreach ($kitDbSale as $kitDbName => $kitDbFn) {
        try {
            $kitDbSnap['sale'][$kitDbName] = $kitDbFn();
        } catch (\Throwable $e) {
            $kitDbErrors['sale.' . $kitDbName] = $e->getMessage();
        }
    }
    $kitDbSnap['sale'] = (object) $kitDbSnap['sale'];
}
$kitDbSnap['errors'] = (object) $kitDbErrors;
if (!$kitDbUtf) {
    $kitDbSnap = $kitDbConv($kitDbSnap);
}

$kitDbFlags = JSON_HEX_TAG | JSON_PARTIAL_OUTPUT_ON_ERROR | (defined('JSON_INVALID_UTF8_SUBSTITUTE') ? JSON_INVALID_UTF8_SUBSTITUTE : 0);
$kitDbJson = json_encode($kitDbSnap, $kitDbFlags);
if ($kitDbJson === false) {
    fwrite(STDERR, 'db-snapshot.php: json_encode: ' . json_last_error_msg() . "\n");
    exit(1);
}
echo "KIT-DB-JSON-BEGIN\n" . $kitDbJson . "\nKIT-DB-JSON-END\n";
