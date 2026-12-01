# RENTORA — SECURITY S1: Production Dependency Remediation

**Дата:** 30 ноября 2026 г.  
**Рабочая ветка:** `main`  
**Исходный локальный HEAD:** `f1b57089f5aa4386deb4c2067444e9fa6d1bba86`  
**Область:** только production dependency graph `apps/web`  
**Статус:** production vulnerabilities исправлены локально; commit/push/merge/deploy не выполнялись.

## 1. Executive summary

Frontend production graph обновлён без major-переходов и без изменения бизнес-логики:

| Dependency | До | После | Роль |
|---|---:|---:|---|
| `next` | 16.3.0 | **16.4.6** | direct production |
| `eslint-config-next` | 16.3.0 | **16.4.6** | direct dev, синхронизирован с Next |
| `axios` | 1.19.0 | **1.20.0** | direct production |
| `follow-redirects` | 1.16.0 | **1.16.3** | transitive через Axios |
| `sharp` | 0.35.3 | **0.35.6** | optional transitive через Next |
| `source-map-js` | 1.2.1 | **1.3.0** | transitive через Next/PostCSS/Tailwind |

Результат:

- `npm audit --omit=dev --json`: **0 critical, 0 high, 0 moderate, 0 low**;
- 37 уникальных production advisory из предыдущего triage больше не воспроизводятся;
- SEC-001 и SEC-008 локально переведены в **RESOLVED — pending commit/CI/deploy**;
- полный audit всё ещё содержит только dev-tooling findings: 6 уникальных advisory / 10 npm vulnerability records;
- Webpack production build проходит;
- стандартный Turbopack build не завершает worker и остаётся отдельным build-tool limitation;
- существующий frontend-код и пользовательские Stability & UI Fix 01 изменения не откатывались.

## 2. Защита существующей работы

До изменений проверены:

- `git status --short`;
- `git diff --stat`;
- текущая ветка и HEAD;
- remote configuration.

В рабочей копии уже находились 12 изменённых frontend-файлов Stability & UI Fix 01, отчёты, тест и `qa/`. Они сохранены. S1 изменил только:

- `apps/web/package.json`;
- `apps/web/package-lock.json`;
- добавил этот локальный отчёт.

Не выполнялись `reset`, `clean`, checkout чужих файлов, stash, commit, push, merge или deploy.

## 3. Расхождение Git remote

Локальная `.git/config` содержит:

```text
origin https://github.com/Vvoovvvaa/Rentora.git
```

Пользователь указывает актуальный repository `Rentora-estate/Rentora`. Read-only проверка установила:

- старый GitHub URL отвечает `301 Moved Permanently` на `https://github.com/Rentora-estate/Rentora`;
- `git ls-remote` обоих URL вернул одинаковый default branch `main` и одинаковый remote HEAD `118b631...`.

**Причина:** repository был перенесён/переименован на организацию, а локальный origin остался старым URL, который GitHub продолжает перенаправлять.

Remote автоматически не изменялся. Рекомендуется отдельным явным действием владельца выполнить:

```text
git remote set-url origin https://github.com/Rentora-estate/Rentora.git
```

Это не требуется для dependency fix и поэтому не выполнялось.

## 4. Dependabot reconciliation

GitHub CLI и токены в среде отсутствуют, поэтому приватный список 43 alerts и их state/dismissal metadata недоступен. Публичный GitHub REST API позволил проверить открытые PR.

Подтверждено 16 открытых PR: #5–#20.

### Рекомендации по связанным PR

| PR | Предложение | Рекомендация |
|---|---|---|
| #5 | Axios 1.19.0 → 1.20.0 | Локально реализовано и проверено; PR станет superseded после применения S1 |
| #7 | follow-redirects 1.16.0 → 1.16.3 | Локально получена та же версия транзитивно; отдельный merge не нужен |
| #8 | Sharp 0.35.3 → 0.35.6 | Локально получена та же версия через Next 16.4.6 |
| #10 | source-map-js 1.2.1 → 1.3.0 | Локально выполнено targeted lockfile update |
| #12 | Next 16.3.0 → 16.4.5 | Не merge в текущую S1-ветку: локально выбрана текущая audit-рекомендация 16.4.6; merge понизит версию |
| #6/#9 | js-yaml, minimatch/typescript-eslint | Dev-only; оставить для отдельной dev-tooling remediation после проверки CI |
| #13 | `@eslint/js` 9 → 10 | Не смешивать с S1: major update, backend check в PR завершился failure |
| #18 | React DOM/types 19.3.1 | Не смешивать с S1: frontend build в PR завершился failure |

PR #12 публичные checks были успешны, но его версия уже уступает выбранной 16.4.6. PR #13 имеет failed backend check; PR #18 — failed frontend check. Автоматический merge не выполнялся.

После публикации отдельной S1-ветки Dependabot PR следует закрывать только после того, как GitHub пересчитает alerts на обновлённом lockfile. В рамках этой задачи alerts не закрывались.

## 5. Выбор версий и совместимость

### Next.js 16.4.6

До установки проверено:

- версия существует и является текущей опубликованной Next 16;
- Node engine: `>=20.9.0`; локально Node `22.18.0`;
- peer React поддерживает `^19.0.0`; проект использует 19.2.8;
- TypeScript 5.9.3 совместим;
- npm audit рекомендует 16.4.6 без semver-major.

`eslint-config-next` синхронно обновлён до 16.4.6, чтобы framework и lint rules не расходились.

### Axios 1.20.0

Выбрана минимальная исправленная версия из triage. Это сохраняет минимальный change surface и закрывает все текущие Axios advisory без major-перехода.

Проверены существующие patterns в `lib/api.ts`:

- два `axios.create` clients: user и admin;
- Bearer Authorization interceptors;
- `Accept-Language` header;
- Axios error discrimination;
- cancellation через `AbortSignal`/`axios.isCancel`;
- same-origin `/api` и `/admin-api` rewrites;
- upload/request methods остаются типизированными TypeScript.

Приложение-код для Axios не изменялся.

### Transitive graph

Targeted updates подтверждены `npm ls` и `npm explain`:

```text
axios@1.20.0
└── follow-redirects@1.16.3

next@16.4.6
├── sharp@0.35.6 (optional)
└── postcss@8.5.23
    └── source-map-js@1.3.0

@tailwindcss/postcss / postcss@8.5.26
└── source-map-js@1.3.0 (deduped)
```

Overrides не добавлялись. Транзитивные packages не добавлялись как прямые dependencies.

## 6. Закрытые advisory

Предыдущий frontend triage содержал 37 уникальных production advisory:

| Package | Уникальных advisory до | После |
|---|---:|---:|
| Next.js | 19 | 0 |
| Axios | 12 | 0 |
| follow-redirects | 3 | 0 |
| Sharp | 2 | 0 |
| source-map-js | 1 | 0 |
| **Итого production** | **37** | **0** |

Полные GHSA/CVE и affected ranges перечислены в `DEPENDENCY_SECURITY_TRIAGE.md`. S1 не публикует exploit details.

## 7. Оставшиеся advisory

Полный `npm audit --json` после обновления:

```text
critical: 0
high: 3
moderate: 7
low: 0
total npm records: 10
unique advisory: 6
```

Оставшиеся records относятся только к frontend dev tooling:

- `brace-expansion`;
- `js-yaml`;
- `minimatch`;
- связанные wrapper records `@typescript-eslint/*`, `typescript-eslint`, `zod`.

Они исключены из production install и не входят в `npm audit --omit=dev`. Их не исправляли, чтобы не смешивать S1 с dev-tooling parent/major updates.

## 8. npm audit до и после

| Проверка | До | После |
|---|---|---|
| Full web audit | 15 records: 1 critical, 7 high, 7 moderate | 10 records: 0 critical, 3 high, 7 moderate; все dev-only |
| Production web audit | 5 records: 1 critical, 4 high | **0 records** |
| Unique production advisory | 37 | **0** |

`npm audit --omit=dev --json` после clean `npm ci` завершился exit code 0.

## 9. Установка и lockfile integrity

Выполнены:

1. targeted install Next/eslint-config-next;
2. targeted install Axios;
3. targeted `npm update source-map-js`;
4. `npm ci`;
5. повторные `npm ls`, `npm explain`, audit.

`npm ci` подтвердил согласованность manifest и lockfile. Во время extraction в OneDrive npm выдал `TAR_ENTRY_ERROR` и установил неполный `node_modules/next` без заявленного `types.d.ts`. Это было доказано `Test-Path` и TypeScript errors.

Исправление среды:

- удалена только подтверждённо неполная generated dependency folder `apps/web/node_modules/next` после проверки абсолютного пути;
- повторно установлен `next@16.4.6` из lock-compatible registry package;
- `types.d.ts` восстановлен;
- TypeScript после этого прошёл.

Manifest/lockfile не исправлялись костылём и custom declaration не добавлялся.

## 10. Проверки

### Успешно

| Проверка | Результат |
|---|---|
| `npm ci` | PASS, exit 0; были OneDrive tar warnings, затем повреждённый Next package переустановлен |
| `npm ls --depth=0` | PASS |
| targeted `npm ls` / `npm explain` | PASS; safe versions подтверждены |
| `npm audit --omit=dev --json` | PASS, 0 vulnerabilities |
| TypeScript `npx tsc --noEmit` | PASS после восстановления неполной npm extraction |
| i18n parity | PASS: 1081 values, 821 referenced keys, EN/RU/AM без missing/empty/placeholder mismatch |
| targeted ESLint `lib/api.ts next.config.ts app/layout.tsx` | PASS |
| Jest `apps/web/lib/auth-session.spec.ts` | PASS: 1 suite, 3/3 tests |
| Webpack production build | PASS |
| `/`, `/login`, `/properties`, `/map`, `/messages`, `/my-agency`, `/admin` | HTTP 200 в локальной среде |
| Local Next Image Optimization `/logo.png` | HTTP 200, `image/png` |
| Public properties catalog/featured via rewrite | HTTP 200 |
| Protected chat/agency/subscription without JWT | HTTP 401, guards сохранены |
| Protected admin endpoint without admin JWT | HTTP 401 |
| Axios GET + Accept-Language | PASS, 200, header `hy` отправлен |
| Axios error handling | PASS, protected response распознан как 401 |
| Axios AbortSignal cancellation | PASS, `axios.isCancel === true` |

### Full ESLint

`npm run lint` реально выполнен, но завершился FAIL: 5 errors и 31 warnings.

Errors находятся в существующем, не изменённом S1 коде:

- `admin-agencies-page.tsx` — `react-hooks/set-state-in-effect`;
- `market-pulse.tsx` — `set-state-in-effect` и `immutability`;
- `owner-listings-page.tsx` — `set-state-in-effect`;
- `property-location.tsx` — `set-state-in-effect`.

Warnings включают существующие `no-img-element`, hook dependency и unused declarations. Dependency-adjacent targeted lint прошёл. Эти ошибки не скрыты и не отключены, но не исправлялись, потому что задача запрещает смешивать dependency remediation с unrelated UI/code changes.

## 11. Turbopack и Webpack

### Turbopack — FAIL/HANG

Команда:

```text
npm run build
```

Версия: Next 16.4.6, Node 22.18.0.

Поведение воспроизведено дважды, включая запуск после полного удаления generated `.next`:

1. Next выводит `Creating an optimized production build ...`.
2. Прежняя явная ошибка worker на `market-pulse.module.css` больше не появляется.
3. Все процессы `node/next/npm` исчезают, но PTY остаётся открытым без final output и exit code.
4. После подтверждения отсутствия worker зависшая оболочка завершена Ctrl+C; полученный exit 1 относится к принудительному закрытию пустой PTY, а не к диагностике Next.

Точного stack trace Turbopack не предоставил. Неподтверждённые возможные факторы: Windows/OneDrive filesystem race или внутренний worker crash. Не утверждается, что CSS является причиной. CSS и standard build script не изменялись.

### Webpack fallback — PASS

Команда:

```text
npm run build -- --webpack
```

Первый запуск:

- compilation PASS;
- TypeScript PASS;
- prerender временно остановился на Windows `EPERM mkdir` внутри `.next/server/app/_global-error...`.

После удаления только generated `.next` повторный clean Webpack build прошёл полностью:

- compiled successfully;
- TypeScript finished;
- page data collected;
- 3/3 static pages generated;
- build traces collected;
- exit 0.

Таким образом application compatibility с Next 16.4.6 подтверждена Webpack production build. Default Turbopack остаётся отдельным ограничением среды/worker.

## 12. Regression coverage и ограничения

Проверены без изменения данных:

- Next route rendering/status;
- local Image Optimization;
- public property reads;
- API/Admin rewrites;
- сохранность 401 на user/admin protected endpoints;
- Axios headers/errors/cancellation;
- TypeScript и локализация;
- auth-session regression unit test.

Не выполнялись и не заявлены как PASS:

- визуальная проверка EN/RU/AM на desktop/mobile;
- Manual Search и AI интерактивно;
- Google OAuth login;
- authenticated Favorites/Compare/Messages/My Agency/Admin flows;
- Cloudinary remote image fetch;
- upload mutation;
- создание/изменение реальных данных.

Причина browser limitation: Computer Use остановился до действий, потому что не смог достаточно надёжно определить URL уже открытого Chrome-окна. Ни одного browser click/form submit не выполнялось. Для этих сценариев нужны доступный управляемый browser tab и безопасные тестовые credentials/fixtures.

## 13. Возможные регрессии

1. Next patch/minor может изменить edge cases Image Optimization/cache; local image optimizer проверен, Cloudinary remote pipeline визуально не проверен.
2. Axios adapter/interceptor behavior типизировано и smoke-tested, но upload и authenticated browser sessions требуют отдельной QA.
3. Turbopack default build остаётся нестабильным в этой Windows/OneDrive среде; Webpack fallback PASS.
4. Full lint baseline остаётся красным из-за существующих React Hooks findings.
5. Два lockfile вызывают Next workspace-root warning. Lockfiles намеренные и не удалялись.

## 14. CodeQL backlog — отдельный S2

Указанные пользователем CodeQL findings зафиксированы без изменения файлов:

### CRITICAL

- Type confusion through parameter tampering — `upload.service.ts:116,128,146`.

### HIGH

- DOM text reinterpreted as HTML — `profile-page.tsx:226,395`;
- DOM text reinterpreted as HTML — `create-property-form.tsx:1241`.

`git diff` подтверждает, что эти файлы S1 не изменял. Исправлять их следует отдельным S2 с анализом data flow, tests и бизнес-логики.

## 15. Изменённые файлы

S1:

- `apps/web/package.json`;
- `apps/web/package-lock.json`;
- `SECURITY_FIX_S1.md`.

Другие modified/untracked файлы существовали до S1 и сохранены.

## 16. Git diff --stat

S1 tracked dependency diff:

```text
apps/web/package-lock.json | 384 ++++++++++++++++++++++-----------------------
apps/web/package.json      |   6 +-
2 files changed, 195 insertions(+), 195 deletions(-)
```

`SECURITY_FIX_S1.md` является новым untracked локальным отчётом и обычный `git diff --stat` без `--no-index` его не включает.

Весь текущий tracked worktree вместе с ранее существовавшим Stability & UI Fix 01:

```text
14 files changed, 1142 insertions(+), 600 deletions(-)
```

## 17. Статус SECURITY_AUDIT findings

| Finding | Статус |
|---|---|
| SEC-001 — vulnerable Next runtime | **RESOLVED LOCALLY**: Next 16.4.6, production audit 0, Webpack build PASS |
| SEC-008 — Axios/follow-redirects/Sharp/source-map-js | **RESOLVED LOCALLY**: safe graph подтверждён, production audit 0 |

Статус станет полностью закрытым только после review, CI на целевой ветке и контролируемого deploy. Отчёты не публиковались в GitHub.

## 18. Итог

Критерий dependency remediation достигнут: в frontend production graph нет открытых npm CRITICAL/HIGH или других audit findings. Package manifest и lockfile согласованы, clean install и Webpack production build проходят.

Этап S1 не выполнял commit, push, merge, deploy, remote change, Dependabot dismissal или CodeQL code changes.
