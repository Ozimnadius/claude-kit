# плагин kit (маркетплейс claude-kit) — этап 57

## Этап 57 — число скиллов Битрикса не записано в тексты kit

| Шаг | Статус | Что сделано | Как проверено |
|---|---|---|---|
| 57.1 | ✅ | план этапа 57: убрать устаревшее «46 скиллов» из README и /kit:project-init (источники обновляются раз в месяц, 2026-12-02 добавлен bitrix-visualeditor - теперь 47), выпуск 5.0.1; спека нет, задача короткая | bitrix-skills.js прогнан на пустой папке - код 0, поставлено 47 скиллов (bxmaximum/bitrix-framework-skills@c2b5b48 - 45 без bitrix24-*, bitrix-tools/best-practice@34277a5 - 2); устройство репозиториев не менялось (skills/<имя>/SKILL.md), межскилловая ссылка best-practice-core → best-practice-sql работает при установке рядом; число «46» найдено в README.md:240 и project-init/SKILL.md:51, :217, тесты его не проверяют; сравнение с проектами пользователя - в большинстве нет bitrix-visualeditor, в одном старом не хватает 11, лишних нет |
| 57.2 | ✅ | число скиллов Битрикса убрано из /kit:project-init (вопрос «Ставить скиллы Битрикса?» и п. 4.6) и README: вместо «46 скиллов» - весь набор из двух репозиториев на момент запуска; тест content.test.js не пускает число обратно | node --test tests/content.test.js - новая проверка /\d+ скиллов/ сначала падала (project-init: число скиллов), после правки зелёная; npm test - 767 из 770 прошли, 0 упало, 3 пропущены; claude plugin validate plugins/kit --strict и claude plugin validate . --strict - passed; node tools/kit-denylist.js tree - код 0 |
| 57.3 | ✅ | выпуск kit 5.0.1 - версии в plugin.json и marketplace.json, README: абзац о выпуске 5.0.1 (число скиллов не пишется, свежие скиллы ставит повторный /kit:project-init) и пример «Версия kit»; этап 57 закрыт | npm test - 767 из 770 прошли, 0 упало, 3 пропущены; claude plugin validate plugins/kit --strict и claude plugin validate . --strict - passed; node tools/kit-denylist.js tree - код 0; сверка этапа с планом - задачи 57.1-57.3 сделаны, расхождений нет |

Сверка 2026-12-04 (сверено с: work/plan-skills-count.md): пунктов 3, сделано 3; расхождения: нет.
