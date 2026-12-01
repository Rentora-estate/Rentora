# RENTORA — Dependency Security Triage

**Дата проверки:** 30 ноября 2026 г.  
**Проверенная ревизия:** `f1b5708` и текущая незакоммиченная рабочая копия  
**Режим:** только анализ. Зависимости, lock-файлы и исходный код не изменялись.

> В отчёте намеренно нет exploit payload и пошаговых инструкций по эксплуатации неисправленных уязвимостей. Приведены только идентификаторы advisory, диапазоны версий, оценка достижимости и безопасный план обновления.

## 1. Краткий итог

1. Число **43** воспроизводится локально как **43 уникальных GHSA во frontend dependency graph** (`apps/web/package-lock.json`): 37 production и 6 dev-only advisory.
2. `npm audit` отображает для frontend не 43, а **15 vulnerability records**, потому что одна запись пакета может объединять много advisory, а транзитивная проблема также помечает несколько родительских пакетов.
3. Frontend production содержит 5 затронутых пакетов: `next`, `axios`, `follow-redirects`, `sharp`, `source-map-js`.
4. Backend production чист по текущей npm Advisory Database: `npm audit --omit=dev --json` вернул 0.
5. Backend dev tooling содержит 7 уникальных advisory в `brace-expansion`, `glob` и `minimatch`; из-за распространения по графу npm помечает 20 package records.
6. Во всём проекте обнаружено **46 уникальных advisory** и **10 библиотек, непосредственно имеющих advisory**. После учёта родительских/wrapper packages `npm audit` формирует 33 уникальных имени vulnerability records, либо 35 записей при суммировании двух manifest scope без дедупликации.
7. Наиболее срочная проблема — прямой production dependency `next@16.3.0`: реально используются App Router и Image Optimization (`next/image`), поэтому обновление до версии, рекомендованной audit (`16.4.6`), является блокером публичного deploy.
8. Выводы подтверждают `SEC-001`, `SEC-008` и `SEC-023` из существующего `SECURITY_AUDIT.md`; новых противоречий с ним не обнаружено. Новая проверка уточняет полный состав advisory и объясняет число 43.

## 2. Состояние рабочей копии

До и после анализа `git status --short` показывал существующие пользовательские изменения:

- изменены frontend CSS/TSX/i18n/config/API files;
- неотслеживаемые `SECURITY_AUDIT.md`, `STABILITY_UI_FIX_01_REPORT.md`, agency test и `qa/`;
- package manifests и lock-файлы не имели diff и не изменялись этой задачей.

Найдено ровно два независимых npm-проекта:

| Область | Manifest | Lockfile |
|---|---|---|
| NestJS backend/admin monorepo | `package.json` | `package-lock.json` |
| Next.js frontend | `apps/web/package.json` | `apps/web/package-lock.json` |

Root не объявляет npm workspaces, поэтому audit выполнялся отдельно в корне и в `apps/web`.

## 3. Методика и инструменты

- Node.js `v22.18.0`, npm `11.17.0`.
- `npm audit --json` и `npm audit --omit=dev --json` отдельно для root и `apps/web`.
- `npm ls ... --all` для фактически установленных версий.
- `npm explain` для транзитивных зависимостей и их родителей.
- Публичный GitHub Advisory REST API для сопоставления GHSA ↔ CVE и проверки диапазонов.
- `rg` по реальному frontend-коду для оценки использования Axios, Next Image, Server Actions и cache APIs.
- Сравнение с `SECURITY_AUDIT.md`.

Первый audit внутри ограниченного sandbox не смог разрешить `registry.npmjs.org` (`ENOTFOUND`). Повторные read-only вызовы с разрешённым сетевым доступом завершились и дали результаты ниже. Это ограничение среды, а не ошибка dependency graph.

## 4. Результаты npm audit

### 4.1 Сводка npm vulnerability records

| Проект / команда | Exit code | Critical | High | Moderate | Low | Total records |
|---|---:|---:|---:|---:|---:|---:|
| root `npm audit --json` | 1 | 0 | 1 | 19 | 0 | 20 |
| root `npm audit --omit=dev --json` | 0 | 0 | 0 | 0 | 0 | 0 |
| web `npm audit --json` | 1 | 1 | 7 | 7 | 0 | 15 |
| web `npm audit --omit=dev --json` | 1 | 1 | 4 | 0 | 0 | 5 |

Exit code 1 здесь означает наличие advisory, а не сбой самой команды.

### 4.2 Уникальные advisory

| Scope | Critical | High | Moderate | Low | Всего |
|---|---:|---:|---:|---:|---:|
| Backend production | 0 | 0 | 0 | 0 | 0 |
| Backend dev | 0 | 4 | 3 | 0 | 7 |
| Frontend production | 5 | 15 | 16 | 1 | 37 |
| Frontend dev-only | 0 | 4 | 2 | 0 | 6 |
| Frontend всего | 5 | 19 | 18 | 1 | **43** |
| Весь repo, с дедупликацией GHSA | 5 | 21 | 19 | 1 | **46** |

Разница между количеством records и advisory нормальна:

- `next` — одна package record, но 19 advisory;
- `axios` — одна record, но 12 advisory;
- `@jest/*` и `@typescript-eslint/*` records не имеют собственного advisory: они помечены через уязвимый transitive package;
- одинаковый GHSA может встречаться в обоих lock-файлах и в нескольких установленных ветках версии.

## 5. Проверка GitHub Dependabot

Git remote указывает на `Vvoovvvaa/Rentora`, однако:

- GitHub CLI (`gh`) в среде отсутствует;
- `GH_TOKEN` и `GITHUB_TOKEN` отсутствуют;
- приватный endpoint Dependabot alerts требует авторизованный доступ.

Поэтому фактические open/dismissed Dependabot alerts, их manifest paths и состояние default branch **не проверены**. Публичная GitHub Advisory Database была доступна и использована только для метаданных advisory.

Число 43 точно совпадает с количеством уникальных GHSA в текущем frontend lockfile. Это сильное объяснение наблюдаемого числа, но не доказательство, что 43 записи в GitHub UI имеют тот же состав. GitHub и локальный npm audit могут расходиться из-за:

- другой default branch или более старого lockfile на GitHub;
- отдельного учёта одного advisory для нескольких manifest/location;
- dismissed или уже resolved alerts;
- разного времени обновления GitHub Advisory Database и npm registry;
- различий production/dev и optional dependency;
- агрегирования нескольких advisory в одну npm package record.

Для окончательной сверки нужен `gh` с read-only `security_events` доступом или экспорт alerts из GitHub Security UI. Закрывать alerts без такой сверки нельзя.

## 6. Подтверждённые находки

### DST-001 — `next@16.3.0`

- **Severity:** CRITICAL.
- **Scope:** frontend production.
- **Тип:** direct dependency.
- **Affected:** установленная `16.3.0` входит в диапазон `16.0.0–16.4.4` совокупности advisory.
- **Исправление:** npm audit рекомендует `16.4.6` без semver-major; это предпочтительнее минимальных branch-specific порогов.
- **Причина появления:** версия жёстко закреплена в `apps/web/package.json`, lockfile не обновлён после advisory.
- **Реальная достижимость:** высокая. Проект использует App Router и много `next/image`; `next.config.ts` разрешает Cloudinary remote images. Конструкции `use cache`, `unstable_cache`, `ImageResponse` и Server Actions поиском не найдены, поэтому cache/Server Action advisory имеют меньшую текущую достижимость, но Image Optimization и framework runtime реально используются.
- **Рекомендация:** обновить одновременно `next` и `eslint-config-next` до `16.4.6`, разрешить lockfile поднять `sharp` минимум до `0.35.5`, выполнить clean install, production build и image/SSR/rewrites/cache regression.
- **Риск совместимости:** средний; patch/minor внутри Next 16, но framework update требует build и browser regression.
- **Простыми словами:** основной веб-фреймворк содержит известные критические ошибки, а уязвимые части обработки изображений действительно используются сайтом.

| GHSA | CVE | Severity | Уязвимый диапазон Next 16 | Минимум вне диапазона |
|---|---|---|---|---|
| GHSA-p293-qw3h-jr36 | CVE-2026-75604 | Critical | `>=16.0.0 <16.3.3` | `16.3.3` |
| GHSA-2xp9-vwfh-vxw4 | CVE не назначен | Critical | `>=16.0.0 <16.3.3` | `16.3.3` |
| GHSA-vcvr-r3jv-pc5j | CVE не назначен | Critical | `>=16.2.0 <16.3.6` | `16.3.6` |
| GHSA-3w37-wq28-93x7 | CVE-2026-94544 | Moderate | `>=16.3.0 <16.3.8` | `16.3.8` |
| GHSA-4jqv-mc3x-m676 | CVE-2026-94543 | Moderate | `>=16.0.0 <16.3.8` | `16.3.8` |
| GHSA-39w2-rjm5-chcv | CVE-2026-94486 | Low | `>=16.0.0 <16.3.8` | `16.3.8` |
| GHSA-f87g-xv8r-7p7x | CVE-2026-94485 | Moderate | `>=16.0.0 <16.3.8` | `16.3.8` |
| GHSA-mcj8-r9mp-w47p | CVE-2026-94484 | Moderate | `>=16.0.0 <16.3.8` | `16.3.8` |
| GHSA-cjq9-62q9-8jv4 | CVE-2026-94483 | High | `>=16.0.0 <16.3.8` | `16.3.8` |
| GHSA-2464-fhr4-w9xw | CVE не назначен | Critical | `>=16.0.0 <=16.4.0` | `16.4.1` |
| GHSA-p3m5-59mp-jv5r | CVE-2026-94482 | High | `>=16.0.0 <=16.4.0` | `16.4.1` |
| GHSA-h694-7cp9-m8p3 | CVE-2026-103004 | Moderate | `>=16.3.0 <16.3.8` | `16.3.8` |
| GHSA-673q-mjm6-r5xr | CVE не назначен | Critical | `>=16.0.0 <=16.4.0` | `16.4.1` |
| GHSA-mfr8-8qww-v76h | CVE-2026-119790 | Moderate | `>=16.3.0 <=16.4.4` | `16.4.5` |
| GHSA-vc7v-qv4w-wrv8 | CVE-2026-119351 | Moderate | `>=16.2.0 <=16.4.4` | `16.4.5` |
| GHSA-7qx7-33qx-rqx2 | CVE-2026-119347 | Moderate | `>=16.0.0 <=16.4.4` | `16.4.5` |
| GHSA-f3mh-rxg3-f5g2 | CVE-2026-119346 | Moderate | `>=16.0.0 <=16.4.4` | `16.4.5` |
| GHSA-pc58-hwjq-p385 | CVE-2026-119348 | Moderate | `>=16.0.0 <=16.4.4` | `16.4.5` |
| GHSA-rhh4-g77r-r9qj | CVE-2026-119349 | Moderate | `>=16.0.0 <=16.4.4` | `16.4.5` |

`16.4.5` в последних строках — первая версия вне опубликованного vulnerable range; для совокупного исправления следует использовать именно `16.4.6`, которую вернул текущий npm audit.

### DST-002 — `axios@1.19.0`

- **Severity:** HIGH.
- **Scope:** frontend production.
- **Тип:** direct dependency.
- **Родитель:** root frontend project; `apps/web/lib/api.ts` создаёт user и admin Axios clients.
- **Исправление:** `axios >=1.20.0`.
- **Реальная достижимость:** средняя. Axios активно используется, но запросы в основном выполняются из Client Components к фиксированным same-origin `/api` и `/admin-api`. Это существенно снижает достижимость Node-only HTTP/2/proxy/SSRF веток; browser-side prototype-pollution/header gadgets всё равно нельзя считать автоматически недостижимыми.
- **Рекомендация:** обновить до `1.20.0+`, затем проверить interceptors, auth headers, uploads, cancellation, messages и admin API.
- **Риск совместимости:** низкий/средний; minor update, но поведение adapters и interceptors следует протестировать.
- **Простыми словами:** библиотека всех frontend API-запросов уязвима; часть проблем относится только к Node, но безопаснее обновить прямую зависимость.

| GHSA | CVE | Severity | Affected | Fixed |
|---|---|---|---|---|
| GHSA-vh66-26gq-q6x8 | CVE-2026-101908 | Moderate | `>=1.7.0 <1.20.0` | `1.20.0` |
| GHSA-9fr6-4gfg-395g | CVE-2026-101902 | Moderate | `>=1.0.0 <1.20.0` | `1.20.0` |
| GHSA-c29m-xwm3-cm6r | CVE-2026-101903 | High | `>=1.16.1 <1.20.0` | `1.20.0` |
| GHSA-mghh-pgcx-3jjj | CVE-2026-101906 | High | `>=1.15.0 <1.20.0` | `1.20.0` |
| GHSA-x97p-jq2g-jp4f | CVE-2026-101909 | High | `>=1.15.1 <1.20.0` | `1.20.0` |
| GHSA-3pq3-5fj3-cg6v | CVE-2026-101898 | High | `>=1.13.0 <1.20.0` | `1.20.0` |
| GHSA-542g-h47m-68v8 | CVE-2026-101901 | High | `>=1.13.0 <1.20.0` | `1.20.0` |
| GHSA-j8rh-479h-cp32 | CVE-2026-101904 | Moderate | `>=1.0.0 <1.20.0` | `1.20.0` |
| GHSA-4hqw-qxg8-jxx2 | CVE-2026-101900 | Moderate | `>=1.12.0 <1.20.0` | `1.20.0` |
| GHSA-m8m8-qj5v-23w3 | CVE-2026-101905 | High | `>=1.15.2 <1.20.0` | `1.20.0` |
| GHSA-44g4-m2mj-wpvx | CVE-2026-101899 | Moderate | `>=1.15.0 <1.20.0` | `1.20.0` |
| GHSA-r4gj-5m52-g5wh | CVE-2026-101907 | High | `>=1.17.0 <1.20.0` | `1.20.0` |

### DST-003 — `follow-redirects@1.16.0`

- **Severity:** HIGH.
- **Scope:** frontend production.
- **Тип:** transitive.
- **Родитель:** `axios@1.19.0` (`npm explain follow-redirects`).
- **Исправление:** минимум `1.16.2`; актуальная совместимая версия на момент проверки `1.16.3`.
- **Реальная достижимость:** низкая в текущем browser-first Axios flow, потому что package относится к Node HTTP adapter; риск возрастёт при server-side Axios calls или SSR data fetching.
- **Рекомендация:** после Axios update явно убедиться через `npm ls`, что lockfile выбрал `follow-redirects >=1.16.2`; диапазон Axios `^1.16.0` сам по себе не гарантирует обновление уже закреплённого lockfile.
- **Риск совместимости:** низкий для patch update.
- **Простыми словами:** это внутренний модуль Axios для редиректов; его тоже надо поднять, иначе обновление только верхнего пакета может оставить старую версию в lockfile.

| GHSA | CVE | Severity | Affected | Fixed |
|---|---|---|---|---|
| GHSA-q3jh-wrc6-jgq8 | CVE-2026-111756 | High | `>=1.16.0 <1.16.1` | `1.16.1` |
| GHSA-8r9p-f939-6h3c | CVE-2026-111755 | High | `>=1.16.0 <1.16.1` | `1.16.1` |
| GHSA-mrwp-f3q8-3g9p | CVE-2026-116689 | High | `>=1.16.0 <=1.16.1` | `1.16.2` |

### DST-004 — `sharp@0.35.3`

- **Severity:** HIGH.
- **Scope:** frontend production/optional runtime.
- **Тип:** transitive optional dependency.
- **Родитель:** `next@16.3.0`.
- **Исправление:** минимум `0.35.5`; доступна `0.35.6`. `next@16.4.6` требует `sharp ^0.35.5`.
- **Реальная достижимость:** высокая/средняя. `next/image` используется во многих компонентах, а Cloudinary разрешён как remote image source. Конкретная эксплуатация зависит от входного формата и image pipeline, но обработка изображений является реальной функцией Rentora.
- **Рекомендация:** обновить через Next 16.4.6 и подтвердить `npm ls sharp`; отдельно проверить property images, avatars, fallback, SVG/AVIF rejection и production Image Optimization.
- **Риск совместимости:** низкий/средний; native optional package требует проверки Windows/Linux build artifacts.
- **Простыми словами:** библиотека, которая уменьшает и преобразует изображения, содержит ошибки в нативных форматах; сайт действительно обрабатывает фотографии.

| GHSA | CVE | Severity | Affected | Fixed |
|---|---|---|---|---|
| GHSA-rgj7-g3m4-5g8c | CVE не назначен | High | `<0.35.4` | `0.35.4` |
| GHSA-wq5f-xc86-pv6w | CVE не назначен | High | `<0.35.5` | `0.35.5` |

### DST-005 — `source-map-js@1.2.1`

- **Severity:** HIGH.
- **Scope:** frontend production graph и dev tooling.
- **Тип:** transitive.
- **Родители:** `next -> postcss@8.5.23`, а также direct dev `postcss`/Tailwind chain.
- **Исправление:** минимум `1.2.2`; доступна `1.3.0`.
- **Реальная достижимость:** низкая для публичного runtime: код Rentora не принимает и не разбирает пользовательские source maps. Package всё же присутствует в production graph Next.
- **Рекомендация:** после обновления Next выполнить targeted transitive update/lock refresh и подтвердить `source-map-js >=1.2.2`; не полагаться только на обновление `postcss`, чей диапазон `^1.2.1` допускает старый lock.
- **Риск совместимости:** низкий для `1.2.2`, средний для перехода на `1.3.0` без необходимости.
- **Простыми словами:** проблема находится во внутреннем парсере карт исходников; удалённо она сейчас почти не достижима, но безопасная patch-версия должна попасть в lockfile.

| GHSA | CVE | Severity | Affected | Fixed |
|---|---|---|---|---|
| GHSA-68fv-2mgg-jv7q | CVE-2026-93749 | High | `>=1.0.0 <1.2.2` | `1.2.2` |

### DST-006 — `brace-expansion`

- **Severity:** HIGH.
- **Scope:** dev-only в обоих npm-проектах.
- **Тип:** transitive.
- **Уязвимые установленные версии:** root `1.1.16`; web `1.1.18` и `5.0.9`. Другие установленные `2.1.8`/`5.0.13` ветки безопасны для перечисленных advisory.
- **Родители:** ESLint `minimatch@3.x`; frontend `eslint-config-next -> typescript-eslint -> minimatch@10.2.6`; root Jest/Nest tooling содержит дополнительные безопасные ветки.
- **Совокупное исправление:** `1.1.21` для 1.x и `5.0.12` для 5.x.
- **Реальная достижимость:** низкая для production; риск относится к developer/CI обработке glob patterns. Команды проекта используют фиксированные patterns, а не удалённый пользовательский ввод.
- **Рекомендация:** обновлять родителей/lockfile; если потребуется override, ограничить его совместимым major и обязательно прогнать lint/test/build.
- **Риск совместимости:** низкий внутри той же major ветки; высокий при глобальном override всех веток на 5.x.
- **Простыми словами:** инструмент разворачивания шаблонов путей может потратить слишком много памяти/CPU на специально сложной строке; посетители production backend этот код не вызывают.

| GHSA | CVE | Severity | Affected branches | Safe boundary |
|---|---|---|---|---|
| GHSA-mh99-v99m-4gvg | CVE-2026-14257 | High | `<1.1.17`; старые 2/3/4 branches | `1.1.17` / branch fix |
| GHSA-rgw5-rvv9-x895 | CVE-2026-69152 | High | `<1.1.18`; старые 2/3/4 branches | `1.1.18` / branch fix |
| GHSA-q2hr-2g5m-vwhr | CVE-2026-102277 | Moderate | `<1.1.21`; `4.x–5.0.11` | `1.1.21` / `5.0.12` |
| GHSA-qhr7-859c-m2p7 | CVE-2026-102278 | High | `<1.1.20`; `4.x–5.0.10` | `1.1.20` / `5.0.11` |
| GHSA-6j4f-fj2g-mc7p | CVE-2026-102276 | High | `<1.1.19`; `4.x–5.0.9` | `1.1.19` / `5.0.10` |

Первые два GHSA затрагивают root `1.1.16`, но не web `1.1.18`; поэтому root добавляет два unique advisory сверх frontend 43.

### DST-007 — `glob@13.0.6` и `glob@10.5.0`

- **Severity:** MODERATE.
- **Scope:** backend dev-only.
- **Тип:** transitive.
- **Родители:** `@nestjs/cli@11.0.24`, Jest 30 packages и `test-exclude@7.0.2`.
- **Исправление:** `13.0.7` исправляет glob advisory для 13.x; 10.x требует обновления родителя на ветку вне affected range.
- **Реальная достижимость:** низкая, только CLI/test/coverage filesystem traversal в dev/CI.
- **Рекомендация:** сначала обновить совместимые transitive versions; для `test-exclude`/Jest дождаться или выбрать совместимый parent set. Не обновлять Nest CLI 11 → 12 автоматически: CLI 12 тянет TypeScript 6 и Schematics 12 и требует отдельной compatibility проверки.
- **Риск совместимости:** низкий для 13.0.6 → 13.0.7; средний/высокий для parent major update.
- **Простыми словами:** отмена долгого поиска файлов может не остановить обход вовремя; это касается инструментов разработчика, а не HTTP API.

| GHSA | CVE | Severity | Affected | Fixed |
|---|---|---|---|---|
| GHSA-3g3m-2fjr-6pw4 | CVE-2026-118773 | Moderate | `>=9 <13.0.7`, `14.0.0–14.0.1` | `13.0.7` или `14.0.2` |

### DST-008 — `minimatch@9.0.9` / `10.2.6`

- **Severity:** MODERATE.
- **Scope:** dev-only в root и frontend.
- **Тип:** transitive.
- **Родители root:** `glob@13.0.6`, `test-exclude -> glob@10.5.0`.
- **Родитель web:** `eslint-config-next -> typescript-eslint@8.66.0 -> minimatch@10.2.6`.
- **Исправление:** `minimatch >=11.0.1`; установленная root `11.0.9` в другой ветке уже безопасна.
- **Реальная достижимость:** низкая, lint/test/build patterns; пользовательский input в эти patterns не передаётся.
- **Рекомендация:** во frontend обновить `eslint-config-next` вместе с Next и добиться `typescript-eslint >=8.73.0`; в root обновлять parent toolchain. Не делать несовместимый global override 10 → 11 без тестов.
- **Риск совместимости:** средний, потому что исправленная версия — новый major для уязвимых веток.
- **Простыми словами:** сопоставление очень сложных шаблонов имён файлов может перегрузить процесс; это dev tool, но его parent packages должны быть обновлены.

| GHSA | CVE | Severity | Affected | Fixed |
|---|---|---|---|---|
| GHSA-g3hv-75wg-m249 | CVE-2026-118764 | Moderate | `>=7.0.0 <11.0.1` | `11.0.1` |

### DST-009 — `js-yaml@4.3.1`

- **Severity:** HIGH.
- **Scope:** frontend dev-only.
- **Тип:** transitive.
- **Родитель:** `eslint -> @eslint/eslintrc`.
- **Исправление:** `4.3.2`.
- **Реальная достижимость:** низкая; используется lint/config tooling, а runtime Rentora не парсит пользовательский YAML этим package.
- **Рекомендация:** совместимый transitive update/lock refresh, затем lint.
- **Риск совместимости:** низкий patch update.
- **Простыми словами:** специально сложный YAML может загрузить CPU, но этот parser сейчас находится только в инструментах разработки.

| GHSA | CVE | Severity | Affected | Fixed |
|---|---|---|---|---|
| GHSA-2883-xcg3-v3hh | CVE-2026-84375 | High | `>=4.0.0 <4.3.2` | `4.3.2` |

### DST-010 — `zod@4.4.3`

- **Severity:** HIGH.
- **Scope:** frontend dev-only.
- **Тип:** transitive.
- **Родитель:** `eslint-config-next -> eslint-plugin-react-hooks -> zod`.
- **Исправление:** `4.6.6`; доступна `4.6.7`.
- **Реальная достижимость:** низкая; текущая копия не является runtime validation dependency приложения, а используется ESLint plugin chain.
- **Рекомендация:** обновить eslint-config/toolchain и подтвердить `zod >=4.6.6`, затем lint.
- **Риск совместимости:** низкий внутри Zod 4, но parent plugin должен быть проверен.
- **Простыми словами:** проблема находится в схеме проверки данных инструмента линтинга, не в формах сайта.

| GHSA | CVE | Severity | Affected | Fixed |
|---|---|---|---|---|
| GHSA-mrhx-c7xc-m3w5 | CVE-2023-54404 | High | `<4.6.6` | `4.6.6` |

## 7. Direct и transitive dependency summary

| Package | Current | Scope | Direct/Transitive | Основной parent |
|---|---|---|---|---|
| next | 16.3.0 | web production | Direct | web project |
| axios | 1.19.0 | web production | Direct | web project |
| follow-redirects | 1.16.0 | web production | Transitive | axios |
| sharp | 0.35.3 | web production optional | Transitive | next |
| source-map-js | 1.2.1 | web prod/dev | Transitive | next/postcss/Tailwind |
| brace-expansion | 1.1.16; 1.1.18; 5.0.9 | dev | Transitive | ESLint/minimatch/typescript-eslint |
| glob | 10.5.0; 13.0.6 | root dev | Transitive | Jest/test-exclude/Nest CLI |
| minimatch | 9.0.9; 10.2.6 | root/web dev | Transitive | glob/typescript-eslint |
| js-yaml | 4.3.1 | web dev | Transitive | ESLint/eslintrc |
| zod | 4.4.3 | web dev | Transitive | eslint-plugin-react-hooks |

Дополнительно npm помечает direct dev packages `@nestjs/cli` и `jest`, а также семейства `@jest/*` и `@typescript-eslint/*`, но у них в данном результате нет отдельного advisory object: их status наследуется от уязвимого transitive graph.

## 8. Сравнение с SECURITY_AUDIT.md

| Предыдущее утверждение | Текущая проверка | Статус |
|---|---|---|
| SEC-001: `next@16.3.0`, safe recommendation 16.4.6 | Подтверждено; 19 Next advisory, audit fix 16.4.6 | Совпадает |
| SEC-008: axios/follow-redirects/sharp/source-map-js в production frontend | Подтверждено точными версиями и parent chains | Совпадает |
| SEC-023: root full audit 1 HIGH + 19 MODERATE, production 0 | Подтверждено | Совпадает |
| Backend production audit = 0 | Подтверждено | Совпадает |

Текущий triage добавляет точное CVE/GHSA-сопоставление, разделение 43 frontend advisory на 37 production + 6 dev-only и совместимый порядок исправлений.

## 9. Приоритетный план исправлений

### P0 — до публичного deploy

1. В отдельной ветке обновить `next` и `eslint-config-next` синхронно до `16.4.6`.
2. Обновить direct `axios` минимум до `1.20.0`.
3. Обновить lockfile обычной установкой без `--force`; подтвердить:
   - `next@16.4.6`;
   - `sharp >=0.35.5`;
   - `axios >=1.20.0`;
   - `follow-redirects >=1.16.2`;
   - `source-map-js >=1.2.2`.
4. Повторить `npm audit --omit=dev`, clean production build и regression:
   - Cloudinary/Next Image, property cards/gallery/avatars;
   - App Router navigation и SSR/hydration;
   - `/api` и `/admin-api` rewrites;
   - auth interceptors, uploads, messages, cancellation/errors.
5. Не deploy, пока production audit не покажет 0 critical/high либо каждое исключение не будет формально оценено и принято владельцем риска.

### P1 — frontend dev toolchain

1. После синхронного `eslint-config-next@16.4.6` обновить transitive graph в пределах разрешённых диапазонов.
2. Подтвердить `typescript-eslint >=8.73.0`, `zod >=4.6.6`, `js-yaml >=4.3.2`, безопасные branch versions `brace-expansion`.
3. Если lockfile сохраняет старые versions, использовать минимальные targeted overrides только на соответствующей major branch; не делать глобальный override, ломающий parent semver.
4. Запустить полный frontend lint, TypeScript и production build.

### P2 — backend dev toolchain

1. Обновить безопасные patch transitives (`brace-expansion` в 1.x до 1.1.21, `glob` 13.x до 13.0.7), если parent ranges позволяют.
2. Для `minimatch` 9/10 подготовить отдельную compatibility ветку parent upgrades.
3. Не применять предложенный audit major автоматически:
   - `@nestjs/cli@12.0.15` тянет TypeScript 6 и Schematics 12;
   - переход Jest 30 → 29.7 является downgrade major и требует согласования с `ts-jest`/`@types/jest`.
4. Безопасные варианты: дождаться parent releases с исправленным graph либо выбрать согласованный набор CLI/Jest и доказать его build/test матрицей.
5. Production artifacts должны ставиться с `npm ci --omit=dev`, чтобы dev-only graph не попадал в runtime image.

### P3 — процесс

1. Добавить CI gate: `npm audit --omit=dev --audit-level=high` отдельно для root и `apps/web`.
2. Полный audit dev dependencies оставить отдельным non-blocking/triage job до очистки baseline, затем сделать blocking.
3. Сохранять SBOM и audit JSON как CI artifacts без секретов.
4. Еженедельно сверять Dependabot alerts с обоими lock-файлами, не закрывать alerts только из-за локального нуля.
5. После исправлений повторно получить авторизованный Dependabot export и сопоставить `dependency`, `manifest_path`, `ghsa_id`, `state`, `dismissed_reason`.

## 10. Команды и фактические результаты

Выполнены read-only команды:

- `git status --short`, `git diff --name-only`, `git rev-parse --short HEAD`;
- `rg --files -g package.json -g package-lock.json`;
- root/web `npm audit --json`;
- root/web `npm audit --omit=dev --json`;
- `npm ls ... --all`;
- `npm explain` для всех advisory-bearing transitive packages;
- `npm view` только для package metadata и совместимого upgrade path;
- public GitHub Advisory REST API lookup;
- targeted `rg` по Axios/Next Image/cache/Server Actions;
- `gh --version`, `gh auth status` — CLI отсутствует.

Не выполнялись:

- `npm install`, `npm update`, `npm audit fix`, `npm audit fix --force`;
- изменения `package.json`/lockfiles;
- build/tests, потому что задача была audit-only и dependency graph не менялся;
- commit, push, deploy;
- закрытие/dismiss Dependabot alerts;
- exploit-проверки.

## 11. Ограничения

1. Приватные Dependabot alerts недоступны без авторизованного GitHub клиента.
2. Реальная production OS/hosting topology не подтверждена; Windows-specific Next advisory особенно критичен, если production размещён на Windows.
3. Audit показывает наличие vulnerable code, но не доказывает эксплуатацию.
4. Reachability оценена статически. Полная доказательная проверка потребует staging build, SBOM/call graph и безопасных regression tests после обновления.
5. Advisory database меняется; audit необходимо повторить непосредственно перед remediation и deploy.

## 12. Решение о готовности

Dependency часть frontend **не готова к публичному deploy** до устранения `next@16.3.0` и остальных production high/critical findings. Backend runtime по npm audit в текущем lockfile чист, но это не отменяет другие launch blockers из `SECURITY_AUDIT.md`.

Никакие зависимости в рамках этого triage не изменены.
