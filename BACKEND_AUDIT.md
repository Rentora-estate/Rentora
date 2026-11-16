# Rentora Backend Pre-Production Audit

Дата аудита: 2026-11-14  
Область: `apps/rentora`, `apps/admin`, `libs/common-rentora`, TypeORM entities, конфигурация, CI и тесты.  
Режим: read-only аудит. Исходный код и база данных не изменялись.

## 1. Executive Summary

Backend и admin компилируются, но текущую ревизию нельзя безопасно выпускать публично. Подтверждены четыре P0-блокера:

1. оба процесса выполняют автоматический DDL через `synchronize: true`, при этом миграций нет;
2. отсутствие `whitelist` в `ValidationPipe` вместе со spread/`Object.assign` позволяет массово назначать серверные поля пользователя и объявления;
3. любой авторизованный пользователь может бесплатно активировать PLUS/PRO и многократно получать Boops через production-маршрут `test-purchase`;
4. password-reset использует короткий `Math.random()`-код, ищет его глобально и не проверяет срок действия.

Дополнительно подтверждены: доступ к неопубликованным объявлениям через несколько API, отсутствие logout/block revocation в WebSocket, слабая защита admin API, неограниченные выборки, upload DoS, race conditions, отсутствие нужных индексов и production backup/restore процесса.

Положительные наблюдения:

- JWT пользователя имеет `jti` и HTTP `AuthGuard` проверяет Redis blacklist и блокировку аккаунта;
- публичные search/map/all запросы фильтруют `status=ACTIVE` и `publishing=ACTIVE`;
- операции списания Boops используют pessimistic lock;
- создание объявления сохраняет property/history/images транзакционно и пытается очищать частично загруженные Cloudinary-файлы;
- health endpoints разделены на liveness и readiness; readiness проверяет PostgreSQL и Redis;
- включены shutdown hooks;
- запросы фильтрации строятся параметризованно; прямой SQL injection в проверенных фильтрах не обнаружен;
- `.env`, `docker.env` и `app.yaml` игнорируются Git и не числятся tracked.

### Итог по severity

| Severity | Количество |
|---|---:|
| P0 | 4 |
| P1 | 10 |
| P2 | 10 |
| P3 | 3 |
| Всего | 27 |

Статус `confirmed` означает, что дефект непосредственно следует из исполняемого пути кода. `Risk` означает, что нужна runtime/инфраструктурная проверка для доказательства эксплуатации или масштаба.

## 2. Critical P0 vulnerabilities

### AUD-001 — Автоматическое изменение production-схемы двумя приложениями

- **Severity / status / confidence:** P0 / confirmed / High.
- **File:** `apps/rentora/src/app.module.ts:135-174`, особенно `:170`; `apps/admin/src/admin.module.ts:40-59`, особенно `:55-56`; `app.yaml:4-12`.
- **Evidence:** оба TypeORM connection включают `synchronize: true`; admin использует `autoLoadEntities`, основной backend — отдельный hardcoded список. В репозитории не найдено ни одного migration-файла.
- **Impact:** DDL выполняется при каждом старте двух разных процессов. Возможны несовместимые изменения enum/column/relation, блокировка таблиц, потеря данных и schema drift. Тесты также поднимают эти модули.
- **Reproduction:** запустить любой процесс против копии БД с отличающейся схемой и включить TypeORM schema logging; приложение построит DDL до начала обслуживания запросов. Против production это не выполнялось.
- **Recommended fix:** создать baseline миграцию из проверенного schema dump; `synchronize:false` везде; запускать миграции отдельным one-shot deploy job только одним процессом; добавить rollback и pre-deploy backup.
- **Regression tests:** чистая БД разворачивается миграциями; повторный migrate даёт no-op; rollback/restore rehearsal; оба приложения стартуют с `synchronize:false`.

### AUD-002 — Mass assignment серверных полей пользователя и объявления

- **Severity / status / confidence:** P0 / confirmed / High.
- **File:** `apps/rentora/src/main.ts:51-58`; `apps/admin/src/main.ts:19-26`; `apps/rentora/src/properties/properties.service.ts:130-156,242-263`; `apps/rentora/src/user/user.service.ts:54-85`; `libs/common-rentora/src/database/entity/property.ts:34-65,133-160`; `libs/common-rentora/src/database/entity/user.ts:40-69`.
- **Evidence:** global pipe не включает `whitelist`/`forbidNonWhitelisted`. Runtime body сохраняет неизвестные поля. Затем property create делает `{...dto}`, update — `Object.assign(property, propertyData)`, profile update — `Object.assign(user,dto)`. Entity содержит `publishing`, `status`, `boops`, `boopsExpiredAt`, `owner`, `gmailStatus`, `accauntStatus`, `boopsCount`, `password`, `userRole`.
- **Impact:** пользователь может создать/изменить своё объявление с `publishing=ACTIVE`, включить BOOST без списания, менять системные поля профиля/Boops/verification и записать пароль не через безопасный flow. Это обходит moderation и paid-feature enforcement.
- **Reproduction:** авторизованно отправить extra JSON/multipart fields, например `publishing=ACTIVE&boops=true` в create/update property или `boopsCount=100000&gmailStatus=VERIFIED` в profile change; после save прочитать изменённую сущность. На реальной БД тест не выполнялся.
- **Recommended fix:** глобально `whitelist:true`, `forbidNonWhitelisted:true`; не использовать DTO spread для persistence; строить explicit allowlist update object; исключить system fields отдельными command methods; добавить entity subscribers только как defense-in-depth.
- **Regression tests:** negative e2e для каждого server-owned поля должен вернуть 400 и не менять БД; create всегда PENDING; BOOST меняется только в transactional activation flow.

### AUD-003 — Бесплатная выдача PLUS/PRO и бесконечных Boops

- **Severity / status / confidence:** P0 / confirmed / High.
- **File:** `apps/rentora/src/subscription/subscription.controller.ts:25-49`; `apps/rentora/src/subscription/subscription.service.ts:147-230`.
- **Evidence:** `POST /subscription/test-purchase` защищён только обычным `AuthGuard`. `testPurchase` создаёт ACTIVE paid subscription на 30 дней и каждый раз прибавляет `monthlyBumps`; payment proof, environment gate и idempotency key отсутствуют.
- **Impact:** любой аккаунт получает платные возможности и может повторно накапливать Boops. Это полностью обходит monetization и косвенно открывает expensive analytics.
- **Reproduction:** одним JWT несколько раз вызвать `POST /subscription/test-purchase` с PLUS/PRO и наблюдать рост `boopsCount` и замену active subscription.
- **Recommended fix:** удалить маршрут из production graph либо компилировать test module только в test/dev; реальную покупку активировать только подписанным payment webhook с provider transaction id, unique idempotency constraint и replay protection.
- **Regression tests:** user JWT не может активировать тариф; повтор webhook не меняет баланс; invalid signature отклоняется; transaction одновременно фиксирует subscription и grant ledger.

### AUD-004 — Account takeover через password-reset code

- **Severity / status / confidence:** P0 / confirmed / High.
- **File:** `libs/common-rentora/src/helpers/random-code.ts:1-3`; `apps/rentora/src/auth/auth.service.ts:341-415`; `apps/rentora/src/auth/auth.controller.ts:42-50`; `apps/rentora/src/auth/dto/acceptchangePassword.dto.ts:3-10`; `libs/common-rentora/src/database/entity/secret-code.ts:5-12`.
- **Evidence:** код — 7 цифр из `Math.random`; reset принимает только `code + newPassword`; запись ищется по коду глобально; `acceptChangePassword` не проверяет `createdAt/expiredAt`. Для reset endpoints нет отдельного строгого throttle/attempt counter; default — 300/min. Ответы `USER_NOT_FOUND`/`VERIFY_EMAIL_FIRST` позволяют enumeration.
- **Impact:** действующий код остаётся пригодным без срока до использования/замены; распределённый brute force позволяет сбросить пароль пользователя, которому принадлежит угаданный код. После reset существующие JWT не отзываются.
- **Reproduction:** запросить reset тестового пользователя, дождаться более 10 минут и отправить тот же код — путь кода его принимает; либо перебор `/auth/NewPassword` не привязан к email/challenge. На реальных аккаунтах не выполнялось.
- **Recommended fix:** CSPRNG 128+ bit opaque token либо 6-digit code с challenge id; хранить hash, purpose, user, `expiresAt`, attempt count и usedAt; atomic consume; строгий per-IP/per-account throttle; одинаковый ответ forget; revoke all sessions через tokenVersion/security timestamp.
- **Regression tests:** expired/used/wrong-purpose/wrong-user token отклоняется; параллельное повторное использование успешно только один раз; rate-limit и enumeration tests; reset инвалидирует старые HTTP/WS JWT.

## 3. High P1 issues

### AUD-005 — Неопубликованные/архивные объекты доступны через альтернативные API

- **Severity / status / confidence:** P1 / confirmed / High.
- **File:** `apps/rentora/src/properties/properties.service.ts:309-340,456-504,648-664`; `apps/rentora/src/chat/chat.service.ts:98-152`; `apps/rentora/src/user/user.service.ts:220-276`.
- **Evidence:** public detail проверяет только `status=ACTIVE`, но не `publishing=ACTIVE`; price history не проверяет оба состояния; compare ищет любые id и загружает full owner; chat room/favorite принимают property без public visibility predicate.
- **Impact:** зная id, можно читать pending/rejected listing, адрес/координаты/history, сравнивать его, добавлять в favorites и открывать chat. Compare/chat relations могут раскрывать email, phone, age, status и Boops владельца.
- **Reproduction:** создать PENDING listing и обратиться к `POST /properties/find/:id`, `GET /properties/:id/price-history`; с JWT — compare/chat/favorite.
- **Recommended fix:** единый `PUBLIC_PROPERTY_PREDICATE`; публичные flows всегда ACTIVE+ACTIVE; owner/admin paths отдельные; response DTO с explicit public owner fields.
- **Regression tests:** matrix ACTIVE/PENDING/REJECTED/ARCHIVED для detail/history/compare/chat/favorite; owner/admin остаются совместимы.

### AUD-006 — Broken account-security flows и отсутствие session revocation

- **Severity / status / confidence:** P1 / confirmed / High.
- **File:** `apps/rentora/src/auth/auth.controller.ts:34-39`; `libs/common-rentora/src/decorators/auth-user.decorator.ts:9-14`; `apps/rentora/src/user/user.service.ts:103-117,134-158`; `libs/common-rentora/src/database/entity/user.ts:48-49`.
- **Evidence:** `/auth/Verify` использует `@AuthUser` без `AuthGuard`, поэтому `request.user` undefined; changePassword загружает User без `addSelect('password')`, но password имеет `select:false`, затем передаёт undefined в bcrypt; password/email change не инвалидируют активные JWT.
- **Impact:** email verification и authenticated password change неработоспособны/дают 500; украденные токены остаются действительными после credential change.
- **Reproduction:** вызвать Verify как описано frontend; вызвать user/password с правильным старым паролем; проверить старый JWT после password/email change.
- **Recommended fix:** явный verification challenge либо guard; `addSelect('user.password')`; tokenVersion/session table и revoke-all после security changes; единый auth flow contract с frontend.
- **Regression tests:** verify guest/auth scenarios; valid/invalid old password; old HTTP/WS token rejected after changes.

### AUD-007 — WebSocket игнорирует logout/block и принимает невалидированные payloads

- **Severity / status / confidence:** P1 / confirmed / High.
- **File:** `libs/common-rentora/src/guard/ws-auth-guard.ts:18-56`; `apps/rentora/src/chat/chat.gateway.ts:18-21,30-52,60-125`; `apps/rentora/src/chat/chat.service.ts:49-95`.
- **Evidence:** WsAuthGuard проверяет signature/expiry, но не `jti` blacklist и не `blocked:user`; handshake не аутентифицируется; TypeScript interface не даёт runtime validation; длина/пустота text и roomId не ограничены; нет event throttle. Production WS CORS всегда принимает private-LAN origins и no-origin clients.
- **Impact:** logged-out/blocked пользователь продолжает chat до exp; возможны storage/memory DoS большими сообщениями/частыми events и resource exhaustion анонимными connections.
- **Reproduction:** подключиться, logout/block через HTTP, затем продолжить join/send старым JWT; отправить огромный text или malformed roomId.
- **Recommended fix:** общий token validation service для HTTP/WS; authenticate middleware on connection; blacklist/block/tokenVersion check; class-validator WS DTO, max text, per-socket/user rate limit, maxHttpBufferSize, production origin allowlist.
- **Regression tests:** logout/block immediately disconnects/rejects; malformed/oversized payload rejected; reconnect/resync без дублей.

### AUD-008 — Admin authentication и least privilege недостаточны

- **Severity / status / confidence:** P1 / confirmed / High.
- **File:** `apps/admin/src/admin.module.ts:22-69`; `apps/admin/src/auth/auth.controller.ts:12-42`; `libs/common-rentora/src/guard/admin-auth-guard.ts:20-56`; admin controllers под `apps/admin/src/**`.
- **Evidence:** нет ThrottlerModule/global guard; login/reset возвращают различимые ошибки; admin token не имеет jti/revocation и guard не проверяет существование admin; нет logout; для moderation/user/support/agency endpoints guard проверяет только `type=ADMIN`, но не role. Role enforcement есть лишь внутри create/delete-admin service paths.
- **Impact:** brute force/enumeration admin accounts; удалённый admin сохраняет доступ до JWT expiry; любой admin получает широкий доступ к PII и destructive moderation, если роли предполагали разграничение.
- **Reproduction:** повторять `/admin-auth/login`; использовать токен удалённого admin; вызвать block/delete/moderation токеном минимальной роли.
- **Recommended fix:** admin-specific low throttles + MFA; jti/session store/revoke; guard сверяет active admin; policy/roles decorators на каждом action; audit log в той же transaction.
- **Regression tests:** brute-force 429; revoked/deleted admin 401; role matrix для каждого admin endpoint.

### AUD-009 — Неограниченные выборки и сломанная пагинация

- **Severity / status / confidence:** P1 / confirmed / High.
- **File:** `apps/rentora/src/search/search.service.ts:17-33`; `apps/rentora/src/properties/properties.service.ts:284-383,574-645`; `apps/rentora/src/chat/chat.service.ts:73-95,155-181`; `apps/rentora/src/agency/agency.service.ts:212-228`; admin list services.
- **Evidence:** search/all/map/my/chat/messages/agencies/support/admin lists используют `getMany/find` без limit/cursor. Agency вычисляет safePage/safeLimit после query, а в `take/skip` передаёт raw values; ESLint подтверждает, что safe variables не используются.
- **Impact:** большие JSON, JOIN amplification по images, memory/CPU/DB saturation; arbitrary huge limit/negative pagination; AI сначала получает весь search result и лишь затем `.slice(0,10)`.
- **Reproduction:** запросить broad search/map и agency `limit=1000000`; создать длинный chat и получить весь history.
- **Recommended fix:** общий bounded pagination contract (default/max), cursor для chat; select projection; map clustering payload без всех images; AI query с SQL limit; correct total отдельно.
- **Regression tests:** max limit enforced, stable ordering/cursor, response-size budgets, load tests с большими таблицами.

### AUD-010 — Upload memory DoS и уязвимый multipart stack

- **Severity / status / confidence:** P1 / confirmed / High.
- **File:** `apps/rentora/src/properties/properties.controller.ts:28-31`; `apps/rentora/src/user/user.controller.ts:26-28`; `apps/rentora/src/agency/agency.controller.ts:27-41`; `libs/common-rentora/src/helpers/photo-validator.ts:3-23`; `package-lock.json`.
- **Evidence:** interceptors не задают Multer `limits.fileSize/fields/parts`; validation 20MB выполняется после полного memory buffer, до 10 файлов. `npm audit` подтверждает multiple Multer 2.2.0 DoS advisories.
- **Impact:** один request может удерживать около 200MB плюс overhead; параллельные запросы завершают процесс по OOM/file descriptor exhaustion.
- **Reproduction:** multipart с десятью крупными/aborted files или crafted field names. На живом сервисе не выполнялось.
- **Recommended fix:** обновить Multer/Nest adapter; streaming/direct signed Cloudinary upload; hard transport limits до buffer; magic-byte/decode validation; per-user upload throttle и reverse-proxy body limit.
- **Regression tests:** over-limit rejected before service; aborted upload освобождает ресурсы; MIME spoof rejected; soak test memory plateau.

### AUD-011 — Race conditions обходят limits и создают дубликаты

- **Severity / status / confidence:** P1 / confirmed / High.
- **File:** `apps/rentora/src/properties/properties.service.ts:122-158,422-449,507-546,667-679`; `apps/rentora/src/chat/chat.service.ts:116-150`; `apps/rentora/src/analytic/analytic.service.ts:136-167`; entity files favorites/report/chat-room/agency/analytic.
- **Evidence:** count-then-create/restore не выполняется под lock/transaction; find-then-insert flows не подкреплены unique constraints. Индексы/unique обнаружены только на user/admin/agency scalar fields и subscription plan config.
- **Impact:** параллельные requests обходят maxProperties и создают duplicate favorites, reports, rooms, daily analytics и agencies; показатели и Boops/limits становятся недостоверными.
- **Reproduction:** отправить два синхронных create/restore на последнем slot; два favorite/report/createRoom/agency requests.
- **Recommended fix:** DB unique constraints; atomic insert/upsert; transaction + lock user/subscription quota row; idempotency keys на финансовые/создающие операции.
- **Regression tests:** barrier-based concurrency tests; ровно одна row/один расход/лимит не превышен.

### AUD-012 — Production dependencies содержат известные уязвимости

- **Severity / status / confidence:** P1 / confirmed inventory, exploitability varies / High.
- **File:** `package.json:24-61`, `package-lock.json`.
- **Evidence:** `npm audit --omit=dev` — 15 packages: 1 critical, 6 high, 8 moderate. Включая reachable DoS в `multer@2.2.0`, `engine.io@6.6.9`, `body-parser`; advisories для `nodemailer@9.0.3`, `joi@18.2.3`, `typeorm@1.0.0`; critical `proxy-addr` (эксплуатация зависит от proxy trust configuration).
- **Impact:** сетевой DoS и parser edge cases; часть advisory может не достигаться текущими inputs, но upload/socket/body parsers доступны извне.
- **Reproduction:** сверить audit JSON/advisory ranges; безопасные exploit payloads не отправлялись.
- **Recommended fix:** отдельный upgrade PR по lockfile; минимально patched versions; удалить неиспользуемые `mysql2` и legacy `Express@3`, если подтверждено; regression/load suite перед rollout.
- **Regression tests:** `npm audit --omit=dev` без critical/high или documented exception; multipart/socket/body parser tests.

### AUD-013 — Нет production deployment/backup/restore/migration gate

- **Severity / status / confidence:** P1 / confirmed repository state / High.
- **File:** `app.yaml:1-12`; `.github/workflows/webpack.yml:15-58`; `package.json:8-22`.
- **Evidence:** compose-файл содержит только `postgis/postgis:latest`, опубликованный DB port и volume; нет backend/admin/Redis, healthcheck, TLS/secrets, resource limits. Нет Dockerfile, backup/restore scripts/runbook, readiness probes deployment manifests. CI выполняет только backend default build и frontend build — без admin build, lint, tests, audit, migration check.
- **Impact:** нерепродуцируемый release, потеря данных без проверенного recovery, silent vulnerable deployments; admin может не собираться в CI.
- **Reproduction:** inventory репозитория; migration/backup/Docker/Kubernetes файлы отсутствуют.
- **Recommended fix:** immutable pinned images, production manifests, secret manager, DB private network; PITR + encrypted backups + restore drills; CI gates обоих builds/lint/tests/audit/migration dry-run.
- **Regression tests:** disaster-recovery exercise с измеренными RPO/RTO; smoke + readiness после deploy/rollback.

### AUD-014 — Analytics endpoint отключает throttle и создаёт тяжёлый query fan-out

- **Severity / status / confidence:** P1 / confirmed design, runtime cost not measured / Medium-High.
- **File:** `apps/rentora/src/analytic/analytic.controller.ts:14-28`; `apps/rentora/src/analytic/analytic.service.ts:200-595`.
- **Evidence:** expensive endpoint помечен `@SkipThrottle`; один request запускает множество count/group-by queries, 7/30-day charts и market insights. Нужных composite indexes нет. P0 test-purchase позволяет любому получить premium access.
- **Impact:** authenticated DB DoS и высокая latency; конкурентные chart requests сканируют растущие event tables.
- **Reproduction:** повторять analytics одного property параллельно и измерять SQL; не выполнялось без изолированной БД.
- **Recommended fix:** вернуть strict per-user/property throttle; pre-aggregation/materialized daily counters; batch SQL; cache с versioned invalidation; indexes; request timeout.
- **Regression tests:** query-count assertion, p95 budget, concurrent load and cache invalidation tests.

## 4. Medium P2 issues

### AUD-015 — Отсутствуют индексы под основной search/map/event workload

- **Severity / status / confidence:** P2 / confirmed schema metadata / High.
- **File:** `libs/common-rentora/src/database/entity/property.ts`; favorites, reports, chat-room, property-views, analytik entities; `apps/rentora/src/search/property-filter.helper.ts`.
- **Evidence:** нет `@Index` на `(status,publishing,city,listing,category,price,created_at)`, boops expiry, owner/status; нет composite indexes на event foreign keys+createdAt/date. Coordinates — two doubles, PostGIS geometry/GiST не используется.
- **Impact:** sequential scans/sorts, slow map bounds and analytics as data grows.
- **Reproduction:** EXPLAIN на representative dataset. Не выполнялось: доступная local DB не подтверждена как disposable/test и schema auto-sync создаёт дополнительный риск.
- **Recommended fix:** собрать `pg_stat_statements`; проектировать partial/composite indexes по реальным plans; для карты рассмотреть PostGIS `geography(Point,4326)` + GiST, сохранив API lat/lng.
- **Regression tests:** EXPLAIN plan snapshots и p95 budgets на production-like dataset.

### AUD-016 — Cloudinary/DB cleanup неполный

- **Severity / status / confidence:** P2 / confirmed / High.
- **File:** `apps/rentora/src/properties/properties.service.ts:291-306`; `apps/rentora/src/user/user.service.ts:54-85,176+`; `apps/rentora/src/agency/agency.service.ts:35-68`; admin delete services.
- **Evidence:** property/account/admin deletes не очищают все remote assets; profile replacement создаёт новую image relation без гарантированной cleanup старой; agency create сохраняет DB до upload/image save и не компенсирует remote failure.
- **Impact:** orphaned paid storage, broken images, partial agency records; DB delete и external delete не атомарны.
- **Reproduction:** удалить listing с images; заменить avatar; смоделировать failure после Cloudinary upload.
- **Recommended fix:** outbox/saga cleanup queue, idempotent delete, orphan reconciliation job; upload staging and compensating transaction.
- **Regression tests:** injected failures на каждом шаге; eventual cleanup asserted.

### AUD-017 — Support workflow изменяет данные без save

- **Severity / status / confidence:** P2 / confirmed / High.
- **File:** `apps/admin/src/support-admin/support.service.ts:28-48,78-108`.
- **Evidence:** viewOne меняет admin/status только in-memory; close сохраняет CLOSED, затем назначает admin после save.
- **Impact:** GET-like view mutates response semantics, но изменения не персистятся; assignment/audit trail теряется.
- **Reproduction:** открыть ticket затем reread; close и проверить admin_id.
- **Recommended fix:** viewOne сделать read-only; accept/close — explicit transactional commands с persisted admin/status/timestamps.
- **Regression tests:** reread state, concurrent accept, immutable transition matrix.

### AUD-018 — Изменение опубликованного объявления не возвращает moderation в PENDING

- **Severity / status / confidence:** P2 / confirmed business behavior / High.
- **File:** `apps/rentora/src/properties/properties.service.ts:242-282`.
- **Evidence:** owner может менять title/description/address/price/features, но service не сбрасывает `publishing` после content changes.
- **Impact:** после однократного approval объявление можно полностью заменить без повторной проверки.
- **Reproduction:** изменить description/address approved listing и прочитать public detail/search.
- **Recommended fix:** согласовать с продуктом список material fields; при их изменении ставить PENDING в той же transaction, сохраняя owner edit UX.
- **Regression tests:** material vs non-material field matrix; frontend/admin moderation compatibility.

### AUD-019 — Public detail создаёт две записи на каждый просмотр и имеет race

- **Severity / status / confidence:** P2 / confirmed / High.
- **File:** `apps/rentora/src/properties/properties.service.ts:309-338`.
- **Evidence:** каждый unauthenticated detail request читает entity, увеличивает `property.view`, сохраняет и вставляет PropertyViews; операция не transaction/atomic increment, нет bot dedupe.
- **Impact:** lost updates, write amplification и неограниченный рост таблицы от crawler/attacker; analytics недостоверна.
- **Reproduction:** 100 concurrent requests к одному id; сравнить counter и event count.
- **Recommended fix:** atomic increment/queue, dedupe window по privacy-safe session, bot/rate controls, partition/retention aggregation.
- **Regression tests:** concurrency count, dedupe, retention and analytics reconciliation.

### AUD-020 — Redis connection не готова к production и является обязательным SPOF

- **Severity / status / confidence:** P2 / confirmed config / Medium-High.
- **File:** `libs/common-rentora/src/redis/redis.service.ts:9-54`; `libs/common-rentora/src/guard/auth-guard.ts:78-92`.
- **Evidence:** только host/port; нет username/password/TLS, connect/command timeouts, retry budget, key namespace. Каждый protected HTTP request делает два Redis reads; outage превращает auth API в ошибку.
- **Impact:** компрометация Redis в flat network или полный protected-API outage; reconnect storms.
- **Reproduction:** остановить Redis в staging и вызвать protected endpoint; production failure test не выполнялся.
- **Recommended fix:** managed/private TLS Redis with auth; bounded retry/timeouts/circuit behavior; documented fail-closed policy; metrics and alerts.
- **Regression tests:** Redis outage/latency/credential rotation chaos tests.

### AUD-021 — Email flow сообщает успех при недоставленном security code

- **Severity / status / confidence:** P2 / confirmed / High.
- **File:** `libs/common-rentora/src/smtp/sender.service.ts:23-73,76-112`; auth/user/admin services (`void sendEmail`).
- **Evidence:** SMTP init failure делает transporter null; sendEmail возвращает false. Вызывающие security flows обычно fire-and-forget и не проверяют false, но отвечают «code sent». Нет durable queue/retry/status.
- **Impact:** verification/reset/admin notifications silently теряются; пользователь получает unusable challenge; operational visibility слабая.
- **Reproduction:** недоступный SMTP, вызвать forget/sendCode, получить success при отсутствии письма.
- **Recommended fix:** transactional outbox/queue, retry/DLQ, delivery metric; security-code endpoint возвращает нейтральный accepted, но UI получает корректный resend/retry path.
- **Regression tests:** SMTP down/recovery, retry exactly-once semantics, no secret logging.

### AUD-022 — Ошибки TypeORM-модели и времени

- **Severity / status / confidence:** P2 / confirmed metadata / Medium-High.
- **File:** `libs/common-rentora/src/database/entity/base.ts:7-18`; `user.ts:88-117`; property/entity files.
- **Evidence:** `Base.expiredAt` ошибочно `@CreateDateColumn` у каждой сущности; secret code переиспользует `createdAt` как expiry; inverse chat relations в User объявлены `ManyToOne`, хотя логически OneToMany; несколько collection properties типизированы singular; schema names содержат опечатки (`celling_heinght`, `price-hsitory`, `sneder_id`, `chatRomms`).
- **Impact:** неправильная metadata/serialization, неоднозначная expiry semantics и дорогая будущая миграция.
- **Reproduction:** inspect TypeORM metadata/generated schema на disposable DB.
- **Recommended fix:** исправлять только версионированными migrations; отдельные `expiresAt`; корректные inverse decorators/types; compatibility views/renames при необходимости.
- **Regression tests:** metadata snapshot, migration forward/backward, relation load/delete tests.

### AUD-023 — Security headers/CORS/log redaction неполны

- **Severity / status / confidence:** P2 / confirmed configuration / Medium.
- **File:** `apps/rentora/src/main.ts:6-75`; `apps/admin/src/main.ts:5-48`; `apps/rentora/src/app.module.ts:83-115`; `apps/rentora/src/chat/chat.gateway.ts:27-51`.
- **Evidence:** Helmet/security headers не настроены; no-origin CORS принят; WS правила шире HTTP в production; pino redact ограничен authorization/cookies и не включает body code/password/newPassword (body сейчас обычно не сериализуется, но future serializers опасны); admin печатает raw JWT error в console.
- **Impact:** слабее browser hardening, origin-policy drift и риск утечки sensitive diagnostics.
- **Reproduction:** проверить response headers/origin matrix; вызвать invalid admin JWT и наблюдать console.
- **Recommended fix:** Helmet с проверенной CSP; единый strict origin service; explicit proxy policy; structured logger и body redaction allowlist.
- **Regression tests:** header/origin matrix, log snapshot без credentials/codes.

### AUD-024 — Cron jobs не координируются между replicas и listing expiry использует createdAt

- **Severity / status / confidence:** P2 / confirmed design / Medium.
- **File:** `apps/rentora/src/properties/crons/boops-expiration.service.ts`; `listing-expiration.service.ts:30-45`; `apps/rentora/src/app.module.ts:74`.
- **Evidence:** scheduler запускается в каждом instance без distributed lock; listing expiration считает возраст от первоначального `createdAt`, не от publish/restore/renew timestamp.
- **Impact:** duplicate work/email, contention; restored listing может почти сразу снова истечь.
- **Reproduction:** два replicas на staging; restore старого listing перед daily cron.
- **Recommended fix:** leader/distributed advisory lock; explicit `publishedAt/expiresAt`; idempotent state transition.
- **Regression tests:** multi-instance cron, restore/renew boundary and timezone tests.

## 5. P3 / quality issues

### AUD-025 — Lint gate не проходит и default script изменяет код

- **Severity / status / confidence:** P3 / confirmed / High.
- **File:** `package.json:17`; ESLint config and backend sources.
- **Evidence:** `npm run lint` содержит `--fix`, поэтому непригоден для read-only CI. Без fix найдено 5257 problems; 5240 — CRLF/Prettier drift. С выключенным Prettier осталось 14 errors и 3 warnings, включая ignored safe pagination, unsafe values и upload typings.
- **Impact:** quality regressions не блокируются; lint в CI мог бы массово менять checkout.
- **Reproduction:** выполненные команды перечислены ниже.
- **Recommended fix:** разделить `lint` (check) и `lint:fix`; закрепить EOL `.gitattributes`; устранить 17 semantic findings.
- **Regression tests:** clean checkout `npm run lint` exit 0 и no diff.

### AUD-026 — API semantics и naming увеличивают integration risk

- **Severity / status / confidence:** P3 / confirmed / High.
- **File:** controllers: `POST /properties/find/:id`, `POST /properties/comapre/...`, admin `resotre`, mixed-case auth paths.
- **Evidence:** read operations используют POST, route spelling/casing inconsistent.
- **Impact:** cache/proxy/tooling несовместимость и frontend mistakes; не security blocker сам по себе.
- **Reproduction:** controller route inventory.
- **Recommended fix:** добавить корректные versioned aliases, сохранить старые до deprecation; OpenAPI contract tests.
- **Regression tests:** old/new route compatibility and generated client tests.

### AUD-027 — Наблюдаемость неполная

- **Severity / status / confidence:** P3 / confirmed repository state / Medium.
- **File:** `apps/rentora/src/app.module.ts:83-116`; `apps/rentora/src/upload/upload.service.ts:9-99`; infra files.
- **Evidence:** есть pino request IDs и локальные OpenTelemetry spans, но не найден exporter/provider, metrics endpoint, alert rules, SLO dashboard или error tracking integration.
- **Impact:** latency/error/resource regressions и failed external calls обнаруживаются поздно.
- **Reproduction:** inventory config; runtime telemetry backend не предоставлен.
- **Recommended fix:** OTel SDK/exporter, RED metrics, DB pool/Redis/Socket/queue metrics, structured error reporting, alerts tied to SLO.
- **Regression tests:** synthetic failure produces trace/metric/log correlation and alert in staging.

## 6. Performance bottlenecks

| Hot path | Evidence | Primary risk | Priority remediation |
|---|---|---|---|
| Public search | images/agency joins + `getMany()` | full-table response and memory | bounded pagination, projection, indexes |
| Public map | bounds + all matching images, no cap | large viewport DoS | compact marker DTO, cap/clustering, spatial index |
| Property detail | two writes per read | write amplification, lost increments | queue/atomic counter/dedupe |
| Analytics | many counts/group-bys, `SkipThrottle` | DB fan-out | pre-aggregation, indexes, throttle/cache |
| Chat history | all messages + relations | response growth | cursor pagination and projection |
| Admin lists | unbounded full relations | operational UI/API failure | page/cursor + count |
| Upload | memory buffering up to 10x20MB | OOM | proxy/Multer limits, streaming |
| AI search | full DB result before `slice(0,10)` | DB/memory + AI latency | SQL limit and total count |

Redis используется для security state, но не для data cache; следовательно, invalidation bug не найден, однако заявленного caching layer фактически нет. Cloudinary/OpenAI/SMTP имеют частичные timeouts/retries: SMTP настроен с timeouts, OpenAI использует library defaults, Cloudinary upload не имеет явного application deadline.

## 7. Database and migration risks

- Миграции отсутствуют; schema ownership распределена между двумя процессами.
- Connection pool size, idle/acquire timeout, statement timeout, SSL verify и application name не настроены явно.
- PostgreSQL image `latest` не закреплён по версии/digest.
- PostGIS образ используется, но spatial type/index не используется.
- Нет DB-level uniqueness для бизнес-инвариантов: favorite `(user,property)`, report `(user,property)`, chat room `(property,client)`, daily analytic `(property,date)`, agency owner и active subscription/payment transaction.
- Нет documented backup schedule, retention, PITR, restore validation, RPO/RTO.
- DELETE/cascade поведение частично задано на inverse OneToMany side, которое не владеет FK; фактические constraints нужно сверить schema dump.

`EXPLAIN ANALYZE` и schema inspection не выполнялись: `.env` указывает локально идентифицированную БД, но нет доказательства, что она disposable/test. При `synchronize:true` запуск Nest/Jest против неё небезопасен. Следующий аудит должен работать на восстановленном anonymized snapshot в отдельном namespace.

## 8. Endpoint-by-endpoint security review

Обозначения: **Public**, **User**, **Admin**. Строки описывают фактическую защиту controller/service, а не желаемую.

### Rentora API

| Endpoint | Auth | Review |
|---|---|---|
| `GET /` | Public | Smoke only; не health check. |
| `POST /auth/register` | Public, 5/min | DTO validation есть; enumeration/abuse tests отсутствуют. |
| `POST /auth/login` | Public, 5/min | JWT+jti; Redis revocation поддерживается. |
| `POST /auth/sendCode` | Public, 300/min default | Enumeration, слабый code flow, delivery not verified. |
| `POST /auth/Verify` | Фактически Public | Broken: `@AuthUser` без guard. |
| `POST /auth/forget` | Public, 300/min | Enumeration и слабый reset challenge. |
| `POST /auth/NewPassword` | Public, 300/min | P0 global code/no expiry; no session revoke. |
| `POST /auth/logout` | User | HTTP jti blacklist работает; WS не учитывает. |
| `GET /search` | Public | Visibility корректна; no pagination. |
| `POST /properties/create` | User | Owner/agency checks есть; mass assignment и quota race. |
| `PATCH /properties/:id` | User/owner | Owner predicate есть; mass assignment и no re-moderation. |
| `GET /properties/my` | User | Owner-scoped; unbounded, full owner relation. |
| `GET /properties/:id/price-history` | Public | Нет visibility filter. |
| `DELETE /properties/:id` | User/owner | Owner-scoped; Cloudinary cleanup отсутствует. |
| `POST /properties/find/:id` | Public | Нет publishing filter; mutating view counter. |
| `GET /properties/map` | Public | Correct ACTIVE/ACTIVE/bounds; no cap/compact projection. |
| `GET /properties` | Public | Correct ACTIVE/ACTIVE; unbounded. |
| `POST /properties/archive/:id` | User/owner | Owner checks; idempotency semantics weak. |
| `POST /properties/restore/:id` | User/owner | Owner checks; quota race, old createdAt expiry. |
| `POST /properties/comapre/:id1/:id2` | User | Any property state + excessive owner relation. |
| `POST /properties/report/:id` | User | App duplicate check; race without unique. |
| `GET /properties/my-reports` | User | User-scoped; unbounded. |
| `GET /properties/my/map` | User | Correct owner/bounds; no cap. |
| `POST /properties/boops/:id` | User/owner | Transaction/pessimistic locks good; upstream free Boops P0. |
| `POST /chat/room` | User | No public-visibility check; duplicate-room race. |
| `GET /chat/rooms` | User | Scoped by participant; returns broad relations, unbounded. |
| `GET /chat/:roomId/messages` | User/participant | BOLA check good; unbounded. |
| WS `joinRoom` | User JWT | Participant check good; revoked/blocked token accepted. |
| WS `sendMessage` | User JWT | Participant check; no runtime DTO/length/rate limit. |
| WS `getMessages` | User JWT | Participant check; unbounded. |
| `POST /user/change` | User | P0 mass assignment; upload limits missing. |
| `POST /user/password` | User | Broken due `password select:false`; no revoke. |
| `POST /user/email` | User | No password re-auth; no revoke. |
| `GET /user/me` | User | User-scoped; broad nested properties possible. |
| `DELETE /user/del` | User | User-scoped; remote asset cleanup incomplete. |
| `POST /user/fav/:id` | User | Any property state; duplicate race. |
| `GET /user/fav` | User | User-scoped; broad owner relation/unbounded. |
| `POST /support/create` | User | User-scoped; text max lengths need bounds. |
| `GET /support` | User | Correct user predicate; unbounded. |
| `GET /support/:id` | User | Correct user predicate. |
| `POST /support/:id` | User | Correct user predicate; cancel semantics. |
| `GET /agency/all` | Public | Verified only; unbounded. |
| `GET /agency/one/:id` | Public | Verified only. |
| `GET /agency/:id/properties` | Public | ACTIVE/ACTIVE; raw pagination bug. |
| `POST /agency/create` | User | Owner set server-side; one-agency race; upload partial state. |
| `PATCH /agency/change` | User/owner | Allowed field whitelist good; resets verification. |
| `DELETE /agency/:id` | User/owner | Owner predicate and logo cleanup present. |
| `GET /agency/my` | User | Owner-scoped. |
| `GET /subscription/plans` | Public | Read-only config. |
| `GET /subscription/me` | User | User-scoped. |
| `POST /subscription/test-purchase` | User | P0 free paid plan/Boops. |
| `GET /analytic/property/:id` | User/owner/premium | Ownership and plan checks; throttle explicitly disabled. |
| `POST /ai/chat` | User, 10/min | Auth/rate present; external timeout/cost budgets need hardening. |
| `GET /health/live` | Public | Correct process liveness. |
| `GET /health/ready` | Public | PostgreSQL+Redis, 1s DB timeout; suitable readiness base. |

### Admin API

| Endpoint group | Auth | Review |
|---|---|---|
| `POST /admin-auth/login` | Public | No throttle/MFA; enumeration. |
| `POST /admin-auth/sendCode`, `/newPassword` | Public | No throttle; short code; reset implementation always rejects new password after hashing due self-compare. |
| `POST /admin-auth/create` | Admin + service super-admin check | Guard token not revocable; service role check exists. |
| `POST /admin-auth/change-password` | Admin | No revoke of other sessions. |
| `/admins/users`, `/find/:id`, `/search`, `/me` | Admin | Broad PII access; some paths do not recheck admin DB. |
| `/admins/block/:id`, `/unBlock/:id` | Any ADMIN token | No per-route role policy; Redis state updated. |
| `/admins/admin/:id`, `/all-admins` | Any ADMIN token | Admin directory exposure; no pagination. |
| `/admins/delete-admin/:id` | Admin + service super-admin check | No token revocation/session invalidation. |
| `/admins-properties/*` | Any ADMIN token | No least-privilege policy; unbounded lists; delete/log not guaranteed one transaction and remote images remain. |
| `/admins-agency/*` | Any ADMIN token | No role policy; unbounded lists. |
| `/support-admin/*` | Any ADMIN token | Workflow persistence bugs; unbounded PII relations. |

## 9. Missing tests

В репозитории найдены только два e2e smoke-файла (`apps/rentora/test/app.e2e-spec.ts`, `apps/admin/test/app.e2e-spec.ts`), оба проверяют лишь `GET / -> Hello World`. Rentora e2e config также не маппит `@app/common-rentora`, хотя приложение его использует.

Обязательные отсутствующие suites:

1. Auth: register/login enumeration, brute force, verification, reset expiry/one-time use, revocation.
2. Authorization/BOLA: owner/admin/other-user matrix для каждой сущности.
3. Moderation: PENDING/REJECTED/ARCHIVED visibility across detail/history/compare/chat/favorites/map/search.
4. Mass assignment negative tests.
5. Subscription/payment webhook/idempotency/Boops ledger.
6. Concurrency: listing quota, favorites/reports/chat rooms/daily analytics/agency.
7. WebSocket: handshake auth, room BOLA, logout/block/reconnect/duplicate events.
8. Upload: size/parts/magic bytes/abort/cleanup/OOM budget.
9. Search/map pagination, max bounds/result cap and query plans.
10. Cron: multi-replica idempotency, timezone and expiry transitions.
11. External failures: PostgreSQL, Redis, SMTP, Cloudinary, OpenAI timeout/recovery.
12. Migration forward/rollback/schema drift and restore drill.

Тесты не запускались намеренно: они импортируют реальные AppModule/AdminModule, которые при init подключаются к configured DB с `synchronize:true`. Без подтверждённой ephemeral test DB это может изменить схему и нарушить условие read-only аудита.

## 10. Production readiness checklist

| Gate | Status | Evidence / exit criterion |
|---|---|---|
| P0 closed | **FAIL** | AUD-001..004 открыты |
| Rentora production build | PASS | `nest build rentora`, exit 0 |
| Admin production build | PASS | `nest build admin`, exit 0 |
| Non-mutating ESLint | **FAIL** | 5257 total; 14 errors + 3 warnings без Prettier |
| Unit/integration/e2e | **BLOCKED/ABSENT** | только unsafe smoke tests |
| Production dependency audit | **FAIL** | 1 critical, 6 high, 8 moderate |
| Versioned migrations | **FAIL** | migration files absent; synchronize enabled |
| Payment integrity | **FAIL** | test-purchase production route |
| Authorization matrix | **FAIL** | unpublished exposure, WS/admin gaps |
| Pagination/resource limits | **FAIL** | broad unbounded endpoints |
| Upload hard limits | **FAIL** | post-buffer validation only |
| Backup/PITR/restore drill | **NOT EVIDENCED** | artifacts/runbook absent |
| Health/readiness | PARTIAL PASS | rentora has live/ready; admin no equivalent |
| Graceful shutdown | PASS | hooks enabled; Redis quit implemented |
| Observability/SLO alerts | **NOT EVIDENCED** | logger only; no exporter/alerts |
| Secrets committed | PASS for inspected files | env/app yaml ignored and untracked; secret manager not evidenced |
| TLS/private network/resource limits | **NOT EVIDENCED** | deployment manifests absent |

## 11. Step-by-step remediation roadmap

### Phase 0 — немедленно до любого public traffic

1. Закрыть/удалить `test-purchase` из production; не трогать баланс вручную.
2. Включить DTO whitelist/forbid и заменить persistence spreads explicit allowlists; покрыть negative tests.
3. Исправить reset challenge и revoke-all; затем ротировать security assumptions, а не JWT secrets без плана.
4. Сделать baseline schema backup; подготовить migrations; только после dry-run выставить `synchronize:false` в обоих процессах.

### Phase 1 — security boundaries

5. Ввести единый public property predicate и public response DTO.
6. Унифицировать HTTP/WS token validation, admin sessions/revocation/MFA/role policies.
7. Исправить Verify/changePassword и credential-change revocation.
8. Обновить vulnerable runtime dependencies и поставить transport upload limits.

### Phase 2 — integrity and scale

9. Добавить unique constraints/idempotency ledger/transactions для limits, favorites, reports, rooms, analytics и payment events.
10. Ввести bounded pagination/cursors и compact map/search projections.
11. Добавить индексы по EXPLAIN на production-like snapshot; затем spatial migration при доказанной пользе.
12. Исправить view tracking, analytics pre-aggregation и cron leadership.

### Phase 3 — operational release engineering

13. Production manifests: pinned images, private DB/Redis, TLS, resources, probes, separate migration job.
14. Backup/PITR policy и фактический restore rehearsal с измеренными RPO/RTO.
15. CI gates: both builds, lint check, unit/integration/e2e on ephemeral services, audit policy, migration dry-run.
16. OTel/metrics/error tracking/SLO alerts и external dependency failure drills.

## 12. Реально выполненные команды и результаты

| Command | Result |
|---|---|
| `rg`/`Get-Content` inventory по backend/admin/common/config/tests | Выполнено; секретные значения не выводились |
| `git status --short` | Выполнено read-only; существующие frontend/package/common изменения обнаружены и не изменялись |
| `git ls-files -- .env docker.env app.yaml` | Пусто: эти sensitive files не tracked |
| `npx nest build rentora` | exit 0; webpack success, 47.976s |
| `npx nest build admin` | exit 0; webpack success, 9.008s |
| `npx eslint ... --no-cache` | exit 1; 5257 problems (5254 errors, 3 warnings), в основном CRLF/Prettier |
| `npx eslint ... --rule "prettier/prettier: off"` | exit 1; 17 problems (14 errors, 3 warnings) |
| `npm audit --omit=dev --json` | exit 1; 15 production vulnerabilities: 1 critical, 6 high, 8 moderate |
| `npm ls typeorm multer nodemailer joi socket.io engine.io body-parser proxy-addr --depth=1` | Выполнено; ключевые installed versions зафиксированы |
| Поиск migration/test/infra файлов | Миграций нет; только 2 smoke e2e; Dockerfile/deploy manifests не найдены |

## 13. Что не удалось/небезопасно проверить

- Не запускались Jest/e2e и Nest runtime: test modules используют configured DB и `synchronize:true`; isolation не доказана.
- Не выполнялись SQL/EXPLAIN/lock tests: нет подтверждённого anonymized production-like disposable snapshot.
- Не проверялись реальные Redis failover/TLS, SMTP delivery, Cloudinary cleanup и OpenAI latency/cost: внешние test accounts/isolated environment не предоставлены.
- Не выполнялся dynamic penetration test, brute force, large upload или Socket.IO flood против работающего сервиса.
- Не проверены фактические DB constraints/cascades, backup policy и cloud/IaC вне репозитория.
- Frontend/admin-client compatibility оценена статически по существующим contracts; end-to-end clients не запускались.

## 14. Блокеры публичного запуска

1. Все четыре P0.
2. Unpublished property exposure и broad relation leakage.
3. WS/admin revocation и authorization gaps.
4. Reachable upload/socket/body-parser vulnerabilities и отсутствие upload limits.
5. Отсутствие безопасных migrations и проверенного backup/restore.
6. Отсутствие pagination/resource caps на публичных hot paths.
7. Отсутствие automated security/regression tests и failing lint/audit gates.

Минимально рискованный порядок исправления: сначала отключить test-purchase; затем whitelist/explicit mapping; reset/revocation; visibility predicates/DTO; dependency/upload hardening; migration baseline и `synchronize:false`; только после этого constraints/indexes, pagination и operational rollout. Каждую фазу выпускать отдельным малым PR с contract tests для frontend/admin.
