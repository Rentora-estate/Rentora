# RENTORA — полный аудит безопасности (Stage 1)

**Дата аудита:** 30 ноября 2026 г.  
**Область:** `apps/rentora`, `apps/admin`, `apps/web`, `libs/common-rentora`, конфигурация PostgreSQL/Redis/Cloudinary/SMTP/Socket.IO, зависимости и Git-история.  
**Режим:** только чтение. Исходный код, данные, схема БД и инфраструктура не изменялись.  
**Метод:** ручной статический анализ реальных файлов, поиск SQL/HTML/URL sinks, проверка guards/DTO/entities/controllers/services, анализ Git tracking/history без вывода секретов, `npm audit` текущих lockfile.

> Этот документ фиксирует состояние проверенной рабочей копии. `CONFIRMED` означает, что дефект доказан кодом или lockfile; это не означает, что он уже эксплуатировался. `SUSPECTED` зависит от production-развёртывания. `NOT VERIFIED` означает, что требуются доступ к среде, БД, reverse proxy или специализированный scanner.

## 1. Executive summary

В текущем состоянии Rentora **не готов к публичному production-запуску**. Главный блокер — установленный `next@16.3.0`, для которого registry audit сообщает CRITICAL runtime advisories, включая unauthenticated RCE-классы. Дополнительно подтверждены: выдача hash пароля администратора из Support API, отсутствие отзыва старых сессий после обычной смены пароля/email, неограниченные memory uploads и автоматическое изменение production-схемы через `synchronize: true` в двух backend-приложениях.

Подтверждённых SQL Injection не найдено: просмотренные фильтры используют bind-параметры TypeORM, а сортировка выбирается из фиксированного списка. Это положительный результат, но он не отменяет необходимость regression-тестов: helper сортировки принимает строковое имя колонки и станет опасным, если в будущем туда передадут пользовательский ввод.

### Статистика находок

| Уровень | CONFIRMED | SUSPECTED | NOT VERIFIED | Всего |
|---|---:|---:|---:|---:|
| CRITICAL | 1 | 0 | 0 | 1 |
| HIGH | 7 | 0 | 0 | 7 |
| MEDIUM | 11 | 2 | 1 | 14 |
| LOW | 3 | 0 | 0 | 3 |
| **Итого** | **22** | **2** | **1** | **25** |

## 2. Находки

### SEC-001 — уязвимая runtime-версия Next.js

- **Уровень:** CRITICAL
- **Статус:** CONFIRMED
- **Файл:** `apps/web/package.json:12-20` (особенно строка 17); `apps/web/package-lock.json` (resolved dependency graph)
- **Доказательство:** `npm ls` показывает `next@16.3.0`. `npm audit --omit=dev --json` для `apps/web` сообщает CRITICAL по `next` и несколько advisory класса unauthenticated RCE / image optimization / cache disclosure; безопасная версия доступна без semver-major (`16.4.6` по результату audit на дату проверки).
- **Причина:** production dependency закреплена на версии, попадающей в уязвимые диапазоны.
- **Последствия:** в зависимости от включённых Next-функций — удалённое выполнение кода, SSRF, раскрытие/подмена кеша, DoS. Для Windows-hosted сервера один advisory прямо относится к unauthenticated RCE.
- **Безопасная локальная проверка:** `cd apps/web && npm ls next && npm audit --omit=dev`; не отправлять exploit payload в публичную среду.
- **Рекомендуемое исправление:** в отдельной ветке обновить Next минимум до версии, которую текущий audit считает исправленной, пересоздать lockfile, выполнить production build и regression-тесты Image Optimization, App Router, rewrites и кеширования. Повторить audit непосредственно перед deploy.
- **Простыми словами:** фреймворк сайта содержит известные критические ошибки. Даже хороший код приложения не защищает от ошибки внутри самого фреймворка.

### SEC-002 — Support API сериализует hash пароля администратора

- **Уровень:** HIGH
- **Статус:** CONFIRMED
- **Файл:** `libs/common-rentora/src/database/entity/admin.ts:7-24`; `apps/admin/src/support-admin/support.service.ts:28-47,50-75`
- **Доказательство:** `Admin.password` не имеет `select: false`. `viewOneSupport`/`acceptSupport` загружают Admin обычным `findOne`, присваивают сущность в `support.admin` и возвращают Support в HTTP response.
- **Причина:** возврат ORM entity без public response DTO/явного `select`.
- **Последствия:** обладатель украденного admin JWT может получить hash пароля текущего администратора, атаковать его offline и закрепиться через повторно используемый пароль.
- **Безопасная локальная проверка:** на тестовой БД вызвать endpoints тестовым admin и проверить **только список имён JSON-полей**, не публикуя значение `password`.
- **Рекомендуемое исправление:** сделать `Admin.password` `select:false`, выбирать его только в login/reset; никогда не возвращать entity напрямую, добавить AdminPublicDto/mapper и контрактный тест `expect(body).not.toHaveProperty('password')`.
- **Простыми словами:** API отдаёт не сам пароль, но его hash. Hash тоже секретен: его можно долго подбирать вне сервера.

### SEC-003 — смена пароля не отзывает уже выданные JWT/Socket.IO-сессии

- **Уровень:** HIGH
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/user/user.service.ts:121-165`; для сравнения безопасный reset: `apps/rentora/src/auth/auth.service.ts:520-545`
- **Доказательство:** обычная смена пароля проверяет старый пароль и сохраняет новый hash, но не вызывает `rotateUserSessionVersion` и не публикует `revoke-all`. Password reset эти действия выполняет.
- **Причина:** два сценария смены пароля реализованы с разной политикой session revocation.
- **Последствия:** украденный JWT продолжает работать после смены пароля, пока не истечёт (user JWT живёт 1 день).
- **Безопасная локальная проверка:** в тестовой среде получить два токена, одним изменить пароль, вторым вызвать `/user/me`; старый токен должен получить 401, сейчас по коду останется валиден.
- **Рекомендуемое исправление:** после успешной смены пароля атомарно ротировать session version и best-effort отключить sockets, как в password reset; добавить интеграционный HTTP+WS тест.
- **Простыми словами:** пользователь меняет пароль, но вор с уже украденным ключом ещё может входить.

### SEC-004 — смена основного email без re-authentication и отзыва сессий

- **Уровень:** HIGH
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/user/user.controller.ts:44-47`; `apps/rentora/src/user/user.service.ts:167-191`
- **Доказательство:** endpoint требует только текущий bearer JWT; текущий пароль/Google re-auth/code на старый email не проверяется. Email сразу заменяется, статус лишь становится `NOT_VERIFIED`, сессии не отзываются.
- **Причина:** sensitive account change защищён только долговременной сессией.
- **Последствия:** украденный JWT позволяет сменить login identifier и закрепить захват аккаунта; возможна гонка/500 при занятом email.
- **Безопасная локальная проверка:** на отдельном тестовом аккаунте проверить, что запрос с JWT без current password/code меняет email; не использовать реальные адреса.
- **Рекомендуемое исправление:** staged change: re-authentication, уникальность, код на новый (и желательно уведомление старого) адрес, финальная смена в транзакции, отзыв всех сессий.
- **Простыми словами:** одного украденного токена достаточно, чтобы злоумышленник поменял адрес аккаунта.

### SEC-005 — неограниченные multipart uploads в памяти

- **Уровень:** HIGH
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/user/user.controller.ts:26-33`; `apps/rentora/src/agency/agency.controller.ts:27-46`; контрольный безопаснее настроенный endpoint: `apps/rentora/src/properties/properties.controller.ts:31-39`
- **Доказательство:** profile photo и agency logo используют `FileInterceptor` без Multer `limits`; проверка 20 MB выполняется уже после чтения файла в memory storage. Property upload, напротив, ограничивает размер на уровне interceptor.
- **Причина:** лимит поставлен слишком поздно.
- **Последствия:** один или несколько авторизованных клиентов могут исчерпать RAM Node.js до выполнения `PhotoValidator` и вызвать падение процесса.
- **Безопасная локальная проверка:** локально отправить один файл чуть больше настроенного лимита под memory monitoring; не делать нагрузочный тест против production.
- **Рекомендуемое исправление:** установить `limits.fileSize`, `files`, `fields`, body limits в interceptor/reverse proxy; rate limit upload endpoints; streaming/direct signed upload при необходимости.
- **Простыми словами:** сервер сначала целиком принимает огромный файл в память и только потом говорит, что файл слишком большой.

### SEC-006 — `synchronize: true` в обоих backend и отсутствие миграций

- **Уровень:** HIGH
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/app.module.ts:138-176`; `apps/admin/src/admin.module.ts:55-72`; migration-файлы в репозитории отсутствуют
- **Доказательство:** обе TypeORM connections всегда включают schema synchronization, без проверки `NODE_ENV`; `rg --files | rg -i migrat` не нашёл migrations.
- **Причина:** development-механизм используется как production schema management.
- **Последствия:** неожиданный DDL при запуске, блокировки, потеря/изменение данных, дрейф схемы и невозможность надёжного rollback.
- **Безопасная локальная проверка:** поднять копию БД, включить SQL logging и сравнить DDL на старте; никогда не проверять это на production.
- **Рекомендуемое исправление:** `synchronize:false` для production, baseline migration, versioned migrations с review/backup/dry-run/rollback.
- **Простыми словами:** приложение само пытается переделать таблицы при каждом запуске, без контролируемого плана изменений.

### SEC-007 — JWT пользователя и администратора хранятся в `localStorage`

- **Уровень:** HIGH
- **Статус:** CONFIRMED
- **Файл:** `apps/web/lib/auth-session.ts:33-53`; `apps/web/context/admin-auth-context.tsx:14-38`; `apps/web/next.config.ts:59-96`
- **Доказательство:** оба bearer token доступны JavaScript. В Next config отсутствует CSP, уменьшающая XSS blast radius.
- **Причина:** browser session построена на localStorage вместо hardened HttpOnly cookie/BFF.
- **Последствия:** любая будущая XSS или скомпрометированный first-party script может прочитать токены; admin token особенно опасен.
- **Безопасная локальная проверка:** в локальной консоли убедиться только в наличии ключей, не копировать/логировать значения; проверить CSP через response headers.
- **Рекомендуемое исправление:** предпочтительно same-origin BFF с `HttpOnly; Secure; SameSite` cookie, rotation/short TTL; если миграция отложена — строгая CSP, запрет inline/eval, минимизация third-party scripts и отдельная admin origin.
- **Простыми словами:** ключ от аккаунта лежит в месте, которое может прочитать любой JavaScript на странице.

### SEC-008 — дополнительные уязвимые production-зависимости frontend

- **Уровень:** HIGH
- **Статус:** CONFIRMED
- **Файл:** `apps/web/package.json:12-21`; `apps/web/package-lock.json`
- **Доказательство:** `npm audit --omit=dev` сообщает, кроме Next, HIGH для `axios@1.19.0`, `follow-redirects@1.16.0`, `sharp@0.35.3`, `source-map-js`; `npm ls` подтвердил установленные версии. Backend production audit: 0.
- **Причина:** lockfile не обновлён после публикации security fixes.
- **Последствия:** в зависимости от reachable code — DoS/ReDoS, credential leakage across redirects, prototype-pollution gadgets, SSRF и memory-safety риски image processing.
- **Безопасная локальная проверка:** `cd apps/web && npm audit --omit=dev && npm ls axios follow-redirects sharp`.
- **Рекомендуемое исправление:** обновить прямые зависимости и Next так, чтобы обновились transitives; затем lockfile review, build, SSR/rewrites/image tests. Не использовать `npm audit fix --force` без анализа.
- **Простыми словами:** в поставляемом пользователям приложении есть ещё несколько библиотек с опубликованными уязвимостями.

### SEC-009 — endpoint отправки verification code допускает enumeration и email abuse

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/auth/auth.controller.ts:54-56`; `apps/rentora/src/auth/auth.service.ts:311-350`
- **Доказательство:** endpoint публичный, не имеет отдельного строгого `@Throttle`, отвечает `USER_NOT_FOUND` для отсутствующего email и при каждом запросе удаляет старый код/отправляет новый. Действует лишь общий лимит 100/min.
- **Причина:** отсутствие generic response, per-account cooldown и purpose-bound atomic challenge.
- **Последствия:** проверка существования аккаунтов, почтовый spam, постоянная инвалидизация предыдущего кода.
- **Безопасная локальная проверка:** в test environment сравнить status/body для существующего и несуществующего тестового email и проверить cooldown; не рассылать реальные письма.
- **Рекомендуемое исправление:** одинаковый ответ/тайминг, per-IP + per-account Redis limit/cooldown, hashed code, TTL/attempt counter, не раскрывать наличие пользователя.
- **Простыми словами:** по ответу можно узнать, зарегистрирован ли адрес, и многократно слать ему письма.

### SEC-010 — verification code хранится открыто и срок записан в `createdAt`

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `libs/common-rentora/src/database/entity/secret-code.ts:5-12`; `apps/rentora/src/auth/auth.service.ts:322-375`
- **Доказательство:** код хранится plaintext; в `createdAt` записывается будущая дата и затем используется как expiry.
- **Причина:** нет hash/отдельных `expiresAt`, `attempts`, `purpose`.
- **Последствия:** read-only утечка БД немедленно раскрывает действующие email codes; нестандартная семантика timestamps усложняет аудит и очистку.
- **Безопасная локальная проверка:** на локальной БД убедиться, что поле содержит сам тестовый код и `createdAt` находится в будущем; значение не включать в логи.
- **Рекомендуемое исправление:** хранить HMAC/hash, отдельный `expiresAt`, atomic consume и лимит попыток, как уже сделано для password reset.
- **Простыми словами:** секретный код лежит в базе как обычный текст.

### SEC-011 — account-lockout позволяет атакующему блокировать чужие аккаунты

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/auth/auth.controller.ts:48-51`; `apps/rentora/src/auth/auth.service.ts:216-270`
- **Доказательство:** 3 неверных пароля блокируют конкретный аккаунт на 15 минут; после 5 циклов устанавливается permanent block. Controller limit 5/min в основном ограничивает IP, поэтому распределённая атака остаётся возможной.
- **Причина:** счётчик блокирует жертву, а не преимущественно источник атаки/risk signal.
- **Последствия:** targeted denial of service и необходимость вмешательства администратора.
- **Безопасная локальная проверка:** только на тестовом аккаунте выполнить 3 ошибочных входа и проверить статус; не доводить реальный аккаунт до permanent block.
- **Рекомендуемое исправление:** progressive delay, per-IP/device/account composite limits, CAPTCHA/risk challenge, уведомление, безопасное self-unlock; permanent block только администратором/подтверждённым abuse workflow.
- **Простыми словами:** злоумышленник может намеренно ошибаться в пароле жертвы и заблокировать её.

### SEC-012 — проверка типа изображения доверяет клиентскому MIME

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `libs/common-rentora/src/helpers/photo-validator.ts:3-26`
- **Доказательство:** проверяются только `file.size` и `file.mimetype`, которые контролирует клиент; magic bytes/decode отсутствуют.
- **Причина:** metadata считается доказательством формата.
- **Последствия:** non-image/polyglot payload дойдёт до Cloudinary/parser; риск зависит от downstream transformation/delivery policy.
- **Безопасная локальная проверка:** локально отправить текстовый файл с `Content-Type: image/png` и убедиться, что validator его принимает; не загружать вредоносный payload.
- **Рекомендуемое исправление:** signature sniffing и безопасный decode/re-encode, random server filename, строгий Cloudinary `resource_type=image`, delivery headers и запрет SVG, если он не нужен.
- **Простыми словами:** сервер верит наклейке «PNG», не проверяя содержимое файла.

### SEC-013 — неограниченные/дорогие выборки позволяют resource exhaustion

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/search/search.service.ts:17-33`; `apps/rentora/src/properties/properties.service.ts:553-633`; `apps/rentora/src/chat/chat.service.ts:75-98`; `apps/admin/src/support-admin/support.service.ts:18-26`
- **Доказательство:** search/all properties/message history/support list используют `getMany/find` без `take`/cursor. Некоторые запросы загружают images/owner/agency relations.
- **Причина:** отсутствуют обязательные server-side pagination/caps.
- **Последствия:** рост RAM/CPU/DB time и объёма response; authenticated member большой комнаты или публичный search может ухудшить доступность.
- **Безопасная локальная проверка:** наполнить локальную БД синтетическими данными и измерить query count/response size при 1k/10k записей; без production load.
- **Рекомендуемое исправление:** cursor pagination, жёсткий max limit, projection DTO, indexes, query timeout и нагрузочные regression-тесты.
- **Простыми словами:** сервер пытается вернуть «всё сразу», даже если данных станет очень много.

### SEC-014 — analytics отключает глобальный rate limit

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/analytic/analytic.controller.ts:14-29`; тяжёлые aggregations: `apps/rentora/src/analytic/analytic.service.ts:250-320,360-510`
- **Доказательство:** `GET /analytic/property/:id` помечен `@SkipThrottle()` и запускает несколько aggregate/query builder операций.
- **Причина:** дорогой endpoint исключён из общей защиты без отдельного лимита/cache.
- **Последствия:** один валидный PLUS/PRO пользователь может создавать высокую нагрузку на PostgreSQL.
- **Безопасная локальная проверка:** локально выполнить короткий bounded benchmark и проверить, что ответов 429 нет; не stress-test production.
- **Рекомендуемое исправление:** отдельный per-user limit, короткий cache/single-flight, statement timeout и observability.
- **Простыми словами:** самый дорогой отчёт можно запрашивать сколько угодно часто.

### SEC-015 — unsafe pagination в agency properties

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/agency/agency.controller.ts:74-82`; `apps/rentora/src/agency/agency.service.ts:212-228`
- **Доказательство:** raw query strings `page/limit` передаются в `take/skip` на строках 220-221; `safePage/safeLimit` вычисляются только после запроса и не используются.
- **Причина:** валидация/нормализация расположена после security-sensitive sink.
- **Последствия:** очень большой limit, отрицательные/NaN значения вызывают тяжёлые запросы или 500.
- **Безопасная локальная проверка:** локально запросить `limit=100000`, `limit=-1`, `page=x` и проверить SQL/response; не делать это в production.
- **Рекомендуемое исправление:** PaginationDto с `@Type`, `@IsInt`, `@Min`, `@Max(50)` и использовать нормализованные значения до query.
- **Простыми словами:** сервер сначала использует опасное число пользователя, а безопасное число считает слишком поздно.

### SEC-016 — публичный просмотр объявления легко накручивает analytics и растит таблицу

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/properties/properties.controller.ts:79-81`; `apps/rentora/src/properties/properties.service.ts:513-548`; `libs/common-rentora/src/database/entity/property-views.ts:6-15`
- **Доказательство:** каждый публичный POST увеличивает counter и создаёт новую `PropertyViews` строку; dedup/session fingerprint/user association отсутствуют.
- **Причина:** read и tracking mutation объединены без abuse controls.
- **Последствия:** накрутка views/аналитики и бесконтрольный рост БД (до общего 100 req/min/IP).
- **Безопасная локальная проверка:** на тестовом property повторить 2 запроса и проверить рост counter/rows.
- **Рекомендуемое исправление:** idempotency/dedup TTL по user/session+property, отдельный bounded event pipeline, per-property/IP limits и bot filtering.
- **Простыми словами:** простое обновление страницы каждый раз считается новым уникальным просмотром.

### SEC-017 — Redis connection не поддерживает auth/TLS и не валидируется

- **Уровень:** MEDIUM
- **Статус:** SUSPECTED
- **Файл:** `libs/common-rentora/src/redis/redis.service.ts:9-17`; `libs/common-rentora/src/validation/validation.schema.ts:3-54`
- **Доказательство:** клиент задаёт только host/port; schema не проверяет Redis host/port/password/TLS. Фактическая сетевой ACL production не доступна.
- **Причина:** конфигурация рассчитана на доверенную локальную сеть.
- **Последствия:** при внешнем/общем Redis возможны чтение reset/session keys, обход rate limits, публикация revoke events и перехват данных.
- **Безопасная локальная проверка:** из разрешённой staging сети проверить ACL/TLS/auth и `redis-cli --tls` без вывода credentials.
- **Рекомендуемое исправление:** private network, ACL user/password, TLS, validated URL, key prefix/environment isolation, timeouts/retry policy; секрет только через secret manager.
- **Простыми словами:** код умеет подключаться к Redis без пароля и шифрования; безопасно это только если сеть действительно закрыта.

### SEC-018 — PostgreSQL может быть доступен извне и соединение не включает TLS

- **Уровень:** MEDIUM
- **Статус:** SUSPECTED
- **Файл:** `app.yaml:4-12`; `apps/rentora/src/app.module.ts:144-175`; `apps/admin/src/admin.module.ts:62-72`
- **Доказательство:** compose публикует `5000:5432` без loopback binding; image использует floating tag `latest`; TypeORM не задаёт `ssl`. Реальные firewall/managed DB settings не проверены.
- **Причина:** development compose и connection settings могут попасть в production без hardening.
- **Последствия:** exposure PostgreSQL, перехват credentials/traffic в недоверенной сети, непредсказуемое обновление image.
- **Безопасная локальная проверка:** на staging проверить bind address/firewall с разрешённого scanner host и `SHOW ssl`; не сканировать публичные адреса без разрешения.
- **Рекомендуемое исправление:** убрать host port либо bind `127.0.0.1`, private subnet/firewall, TLS verify-full для remote DB, least-privilege DB roles, pin image digest/version.
- **Простыми словами:** контейнерная конфигурация может открыть базу всей сети, а приложение не требует шифрование соединения.

### SEC-019 — отсутствуют DB uniqueness constraints для логических singleton-пар

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `libs/common-rentora/src/database/entity/chat-room.ts:13-34`; `libs/common-rentora/src/database/entity/favorites.ts:6-16`; check-then-create: `apps/rentora/src/chat/chat.service.ts:147-175`, `apps/rentora/src/user/user.service.ts:241-287`
- **Доказательство:** нет unique `(propertyId, clientId)` и `(userId, propertyId)`; service сначала ищет, потом создаёт без transaction/unique catch.
- **Причина:** инвариант существует только на application level.
- **Последствия:** параллельные запросы создают дубли диалогов/избранного, искажают аналитику и увеличивают данные.
- **Безопасная локальная проверка:** локальный concurrency test с двумя одновременными запросами на одну пару.
- **Рекомендуемое исправление:** unique indexes через migration + idempotent insert/upsert и обработка `23505`.
- **Простыми словами:** два одновременных клика могут пройти проверку раньше, чем любой из них сохранится.

### SEC-020 — нет fine-grained RBAC для destructive admin actions

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `apps/admin/src/admins-properties/admins-properties.controller.ts:20-105`; `apps/admin/src/support-admin/support.controller.ts:17-67`; сервисы проверяют существование Admin, но не роль на большинстве операций
- **Доказательство:** `AdminAuthGuard` подтверждает admin session, однако accept/reject/archive/delete properties и support actions доступны обычному `ADMIN`; `SUPERADMIN` используется лишь в отдельных admin-management flows.
- **Причина:** authentication используется вместо permission-level authorization.
- **Последствия:** компрометация любого низшего admin аккаунта даёт широкий destructive/moderation доступ.
- **Безопасная локальная проверка:** тестовым обычным ADMIN вызвать каждый action и составить permission matrix.
- **Рекомендуемое исправление:** явные permissions/role decorators, least privilege, audit log с actor/reason, step-up auth для delete/block.
- **Простыми словами:** система проверяет «это администратор», но не «имеет ли именно этот администратор право удалять».

### SEC-021 — HTTP security headers/CSP не заданы приложениями

- **Уровень:** MEDIUM
- **Статус:** NOT VERIFIED
- **Файл:** `apps/rentora/src/main.ts:7-29`; `apps/admin/src/main.ts:16-48`; `apps/web/next.config.ts:59-96`
- **Доказательство:** в приложениях нет Helmet/Next `headers()`: CSP, HSTS, frame-ancestors/X-Frame-Options, nosniff, Referrer-Policy не задаются. Reverse proxy/CDN не был доступен, поэтому production response может добавлять их снаружи.
- **Причина:** security headers не определены в репозитории.
- **Последствия:** увеличенный ущерб XSS/localStorage tokens, clickjacking, MIME sniffing; без HSTS возможен downgrade при ошибочной HTTP-доступности.
- **Безопасная локальная проверка:** `curl -I` локального production build и staging HTTPS; не выводить cookies.
- **Рекомендуемое исправление:** единая reviewed policy на proxy/Next/Nest, CSP с nonce/hash, HSTS только после полной HTTPS-проверки, frame-ancestors, nosniff, Referrer-Policy, Permissions-Policy.
- **Простыми словами:** браузеру не отправляются дополнительные правила, которые ограничивают опасное поведение страницы.

### SEC-022 — admin ValidationPipe не отсекает лишние поля и env не валидируется

- **Уровень:** MEDIUM
- **Статус:** CONFIRMED
- **Файл:** `apps/admin/src/main.ts:19-25`; `apps/admin/src/admin.module.ts:24-29`
- **Доказательство:** отсутствуют `whitelist`, `forbidNonWhitelisted`, `forbidUnknownValues`; Admin ConfigModule не использует общий Joi schema. User backend настроен строже.
- **Причина:** security defaults двух приложений разошлись.
- **Последствия:** повышенный риск mass assignment при будущих `...dto`/entity save и запуск с отсутствующими/слабыми секретами, приводящий к runtime misconfiguration.
- **Безопасная локальная проверка:** локально добавить неизвестное поле в admin request: сейчас pipe не обязан отклонить его; запустить с отсутствующей test env переменной и проверить fail-fast.
- **Рекомендуемое исправление:** унифицировать strict ValidationPipe, отдельная admin Joi schema с minimum secret entropy и production-only requirements.
- **Простыми словами:** пользователь может прислать поля, которых форма не ожидала, а админ-сервер не проверяет все настройки при запуске.

### SEC-023 — root dev-tooling содержит известные DoS advisories

- **Уровень:** LOW
- **Статус:** CONFIRMED
- **Файл:** root `package.json:66-96`; root `package-lock.json`
- **Доказательство:** полный root `npm audit` показывает 1 HIGH (`brace-expansion`) и 19 MODERATE в Jest/Nest CLI/glob/minimatch цепочке; `npm audit --omit=dev` для backend показывает 0.
- **Причина:** устаревшая dev dependency graph.
- **Последствия:** преимущественно CI/developer workstation DoS при обработке недоверенных glob/file inputs; не обнаружено runtime exposure backend.
- **Безопасная локальная проверка:** `npm audit` и `npm audit --omit=dev`.
- **Рекомендуемое исправление:** обновить Jest/Nest CLI/tooling совместимым набором, защитить CI от untrusted scripts, не применять force-major автоматически.
- **Простыми словами:** production backend-библиотеки чисты по audit, но инструменты разработчика тоже нужно обновить.

### SEC-024 — избыточное логирование идентификаторов и сырых email errors

- **Уровень:** LOW
- **Статус:** CONFIRMED
- **Файл:** `apps/rentora/src/chat/chat.gateway.ts:220-245`; `apps/rentora/src/auth/auth.service.ts:160-174,286-300`
- **Доказательство:** console logs содержат socket/user/room IDs; email failures передаются в `console.error` целым error object.
- **Причина:** operational debug logging обходит структурированный Pino redaction.
- **Последствия:** SMTP library error может содержать адрес/metadata; correlation IDs пользователей попадают в logs без retention policy.
- **Безопасная локальная проверка:** вызвать отказ mock SMTP и просмотреть форму error в локальном log sink, скрывая значения.
- **Рекомендуемое исправление:** только structured logger, allowlist полей (`error.name/code`, request id), production log level/retention/access control, pseudonymous IDs.
- **Простыми словами:** журналы могут сохранить больше данных о пользователях и почтовом сервисе, чем нужно.

### SEC-025 — HTTP/WS guards сначала ищут недокументированный `JWT_SECRET`

- **Уровень:** LOW
- **Статус:** CONFIRMED
- **Файл:** `libs/common-rentora/src/guard/auth-guard.ts:69-95`; `libs/common-rentora/src/guard/ws-auth-guard.ts:56-85`; schema знает только `JWT_SECRET1/2`: `libs/common-rentora/src/validation/validation.schema.ts:3-8`
- **Доказательство:** guards пробуют `JWT_SECRET`, которого нет в schema, затем fallback к `JWT_SECRET1`.
- **Причина:** остаточная логика миграции ключа.
- **Последствия:** лишний exception path на каждый auth request и риск непредсказуемого принятия токенов, если в production случайно задан третий ключ.
- **Безопасная локальная проверка:** unit test matrix с наличием/отсутствием трёх env names; значения не логировать.
- **Рекомендуемое исправление:** один канонический issuer/key config или явный key rotation через `kid` и allowlist старых ключей с deadline.
- **Простыми словами:** сервер проверяет токен двумя разными ключами, хотя конфигурация официально описывает только один пользовательский ключ.

## 3. Подробный аудит SQL Injection

### Проверенные SQL sinks

| Участок | Результат |
|---|---|
| `apps/rentora/src/search/property-filter.helper.ts:12-205` | Все значения (`city`, enum, числа, features) передаются как `:param`. Сортировка — фиксированные колонки внутри `switch`; прямого пользовательского column name нет. |
| `apps/rentora/src/search/search.service.ts:17-33` | QueryBuilder использует именованные параметры для status/publishing. |
| `apps/rentora/src/properties/properties.service.ts:513-529,856-927` | ID и bounds параметризованы; owner constraint параметризован. |
| `apps/rentora/src/auth/auth.service.ts:187-193,773-777,830-834` | Email/ID используют bind params. |
| `apps/admin/src/admins-users/admins.service.ts:214-235` | LIKE-search формирует `%value%` в JS, но передаёт результат bind-параметром — это не SQL concatenation. |
| `apps/rentora/src/analytic/analytic.service.ts` | SQL expressions для dates/counts константные; property/user IDs параметризованы/Repository criteria. |
| `apps/rentora/src/market/market.service.ts` | interval получает `:period`, DTO ограничивает список; order/group expressions константные. |
| Repository `find/findOne/findAndCount` по проекту | Значения передаются TypeORM criteria; raw SQL execution `.query()` не найден. |

### Вывод по SQL Injection

- **CONFIRMED SQL Injection: 0.**
- Нельзя делать вывод «TypeORM автоматически защищает всё»: identifier/ORDER BY нельзя безопасно parameterize обычным value placeholder. Текущий код безопасен потому, что identifier выбирается из закрытого `switch`, а не потому, что используется TypeORM.
- Helper `sortBy(column, direction)` на `property-filter.helper.ts:166-171` должен оставаться private/internal и принимать только compile-time allowlist. Передача туда `dto.sortBy` напрямую создаст SQLi-риск.
- `synchronize:true` — не SQL Injection, но отдельный критичный для данных DB-risk.

### Необходимые SQLi regression tests

1. Для каждого string/query filter: `' OR 1=1 --`, quote, backslash, Unicode, `%/_` и очень длинная строка; ожидать 400 либо буквальный поиск, но не изменение SQL structure.
2. Для sort: неизвестное значение и payload в `sort`; strict DTO должен дать 400.
3. Для IDs/bounds/page/limit: NaN, scientific notation, negative, overflow.
4. В test DB включить query logging и проверять, что payload находится только в parameters, не в SQL identifiers/text.
5. SAST rule: запрет `.query()` и template literals внутри `where/orderBy` без security review.

## 4. Authorization / endpoint review

### Что проверено и выглядит правильно

- Property edit/delete/archive/restore фильтруют по `owner.id`; public detail/search/compare требуют `ACTIVE + publishing ACTIVE` и возвращают allowlisted owner fields.
- My-map фильтрует `owner.id = current userId`; public map не раскрывает pending/rejected.
- Chat HTTP history вызывает `checkRoomAccess`; Socket.IO authenticates connection и каждый event, проверяет room membership, размер message и per-event Redis limit.
- User support endpoints фильтруют owner; analytics проверяет владельца property и тариф (но rate limit issue остаётся).
- Admin guard сверяет роль/состояние с БД и session version, а не доверяет одной JWT role.
- Google OAuth: cryptographic state, one-time Redis value, timing-safe compare, verified Google email, one-time exchange code в HttpOnly/Secure(prod)/SameSite cookie, фиксированный redirect из env, exact Origin check.
- Logout использует `jti` blacklist до `exp` и best-effort disconnect sockets; password reset ротирует session version.

### Основные endpoint-группы

| Группа | Итог |
|---|---|
| `/auth/*` | JWT/Google flow в целом сильный; проблемы SEC-009/010/011/025. |
| `/user/*` | Guard и owner identity корректны; blockers SEC-003/004/005. |
| `/properties/*`, `/search` | BOLA/publication checks корректны; resource abuse SEC-013/016. |
| `/chat/*` + Socket.IO | Room authorization/revocation/rate limits реализованы; history pagination и DB unique constraints отсутствуют. |
| `/agency/*` | Owner checks на change/delete; upload/pagination проблемы SEC-005/015. |
| `/analytic/*` | Owner/plan checks есть; throttle bypass SEC-014. |
| `/subscription/*` | Текущая версия содержит только read endpoints `plans/me`; публичного `test-purchase` или выдачи платного плана не найдено. |
| Admin APIs | AdminAuthGuard есть; password response leak и недостаточный RBAC — SEC-002/020. |

## 5. XSS, CSRF, SSRF, redirect, CORS

- Поиск `dangerouslySetInnerHTML`, dynamic `innerHTML`, `document.write`, JS `eval/new Function` не нашёл пользовательских HTML sinks. Единственный `innerHTML` в `rentora-map.tsx:1119-1126` — константный SVG; price записывается через `textContent`. **Подтверждённой XSS нет.**
- React text rendering экранирует listing/message text. Однако отсутствие CSP + localStorage tokens делает будущую XSS особенно опасной (SEC-007/021).
- JWT передаётся bearer header, не ambient auth cookie, поэтому обычный CSRF к protected API существенно ограничен. OAuth exchange отдельно защищён SameSite cookie + exact Origin + one-time code.
- User-controlled URL fetch на backend не найден; Cloudinary/OpenAI/SMTP используют server config. **Подтверждённой SSRF в application code нет**, но Next/Axios advisories в SEC-001/008 содержат SSRF-классы.
- Google redirect строится из server-side `FRONTEND_URL` и фиксированного path; пользовательский `redirect_uri` не используется. **Open redirect не подтверждён.**
- Admin CORS использует allowlist; Socket.IO production разрешает только `CORS_ORIGINS`. User HTTP API CORS не включает, frontend обращается same-origin через Next rewrites — это не vulnerability само по себе.

## 6. Секреты и Git-история

- `.env`, `docker.env`, `apps/web/.env.local` существуют локально, но не tracked; `.gitignore:38-45` их исключает. Реальные значения в отчёт не включались.
- `git log --all --` для известных env paths не показал commits. High-confidence history grep нашёл только старые generated `.next-backup/*.nft.json`; специальных scanners `gitleaks/trufflehog` в среде нет. Поэтому полная entropy/history проверка — **NOT VERIFIED**.
- Mapbox token классифицирован только по prefix как publishable `pk`, не secret `sk`; URL restrictions в аккаунте Mapbox не проверены.
- `app.yaml` также игнорируется, поэтому production infrastructure-as-code не закреплена/reviewable в текущем Git — operational risk.
- Локальный `docker.env` содержит plaintext DB credentials (значения намеренно не показаны). Это допустимо только при строгих filesystem permissions и отсутствии синхронизации/backup в публичные сервисы; production secrets должны идти через secret manager.

## 7. Уже реализованные механизмы защиты

1. User backend strict ValidationPipe: `transform`, `whitelist`, `forbidNonWhitelisted`, `forbidUnknownValues` (`apps/rentora/src/main.ts:14-24`).
2. Global throttler и точечные более строгие auth/AI limits; AI Redis counters атомарны и имеют TTL.
3. Password hashing bcrypt cost 10; user password и role имеют `select:false`.
4. Password reset: generic response, HMAC email key, hashed code, TTL, atomic max attempts, one-time consume, session rotation.
5. JWT: expiration, `jti`, Redis blacklist, account block, session version; HTTP и WS применяют одинаковые revocation rules.
6. Socket.IO: strict production Origin allowlist, authentication на connection/event, membership checks, 16 KB buffer cap, message length cap, per-event limits.
7. Google OAuth state/exchange flow описан выше; `email_verified` проверяется.
8. Pino redacts Authorization/Cookie/Set-Cookie and emits request IDs (`app.module.ts:86-118`).
9. Property public serializers не отдают password/security entity; owner fields allowlisted.
10. BOOST расходование использует transaction + pessimistic locks (`properties.service.ts:972-1040`), что защищает от параллельного двойного списания.
11. Health endpoints различают liveness/readiness и проверяют PostgreSQL + Redis с timeout.
12. SQL query values параметризованы; dynamic sorting allowlisted.

## 8. PostgreSQL, Redis, migrations и backup

- **Миграции:** отсутствуют; launch blocker SEC-006.
- **Constraints:** unique email/phone/admin identity/OAuth provider pair присутствуют; business-pair constraints chat/favorites отсутствуют (SEC-019).
- **TLS/roles:** production DB grants, `pg_hba.conf`, TLS cert validation, row ownership, extension permissions и connection pool не доступны — требуют infrastructure review.
- **PostGIS:** entity coordinates/query bounds просмотрены; состояние extension и GIST indexes не проверено без БД.
- **Backups:** backup job, encryption, retention, PITR и restore drill отсутствуют в repo и не проверены. Перед launch нужен успешный restore test с измеренным RPO/RTO.
- **Redis:** используется для revocation, reset, OAuth state, AI/WS limits; это security-critical state. Нужны ACL/TLS/private network, мониторинг TTL/evictions и documented fail-closed behavior.

## 9. npm dependencies

### Реально полученные результаты

- Root full audit: **20** (1 high, 19 moderate), в dev-tooling chain.
- Root `--omit=dev`: **0** runtime vulnerabilities.
- `apps/web` full audit: **15** (1 critical, 7 high, 7 moderate).
- `apps/web --omit=dev`: **5** (1 critical, 4 high).

Audit — snapshot registry advisories на дату отчёта; он не заменяет reachability/SBOM/container scan. Версии и advisories могут измениться.

## 10. Проверенные компоненты

- Nest bootstrap/modules/config/ValidationPipe/Throttler/Pino/health.
- User/admin JWT modules, AuthGuard/AdminAuthGuard/WsAuthGuard.
- Registration/login/logout/email verification/password reset/Google OAuth.
- Users/profile/favorites, properties/search/map/price history/reports/BOOST.
- Chat HTTP + Socket.IO, support user/admin, agencies, analytics, subscriptions, AI limits/tools.
- TypeORM entities/relations/unique constraints и QueryBuilder/raw SQL surface.
- Redis wrapper/Lua scripts/PubSub; Cloudinary upload validation; SMTP call sites.
- Next API client/auth contexts/rewrites/image config/security headers and HTML sinks.
- Docker/PostGIS compose file, ignored env presence/tracking, selected Git history patterns.
- Root/frontend npm dependency graphs.

## 11. Что не удалось проверить

1. Реальные production headers/HTTPS/reverse proxy/WAF/CORS, потому что production endpoint не тестировался.
2. DB roles, grants, `pg_hba`, TLS, indexes, query plans, live schema drift и actual PostGIS config — не было безопасного read-only DB connection.
3. Redis ACL/TLS/network exposure/maxmemory/eviction policy.
4. Cloudinary transformation/delivery restrictions, signed upload presets и account ACL.
5. Google/Mapbox/Geoapify key restrictions в provider consoles.
6. SMTP relay restrictions и SPF/DKIM/DMARC.
7. Полный Git secret scan: `gitleaks`/`trufflehog` недоступны; ручной high-confidence scan не равен полной проверке.
8. Runtime DAST, browser CSP/cookie tests, SAST/CodeQL, container/OS image scan.
9. Backup/restore/PITR и incident response.
10. Build/test suites не запускались: задача была audit-only, а build/coverage создают артефакты; source correctness отдельно не заявляется.

## 12. Недостающие security tests

1. Contract tests: ни один public/admin response не содержит `password`, hash, code, security relation, reset/OAuth token.
2. Session tests: logout, change password/email, reset, block должны отзывать HTTP JWT и активные sockets.
3. BOLA matrix: второй пользователь не читает/меняет property, analytics, rooms/messages, support, agency, favorites.
4. Admin permission matrix для ADMIN/SUPERADMIN и audit trail destructive actions.
5. Auth abuse: enumeration-equivalent responses, distributed brute force simulation, code attempts/cooldown/replay.
6. Multipart: oversized count/size, spoofed MIME, corrupt/polyglot image, slow upload, Cloudinary failure cleanup.
7. SQLi tests из раздела 3.
8. Pagination/load tests с жёсткими caps для search/map/chat/support/agency/analytics.
9. Concurrency: favorite/chat/report uniqueness, BOOST double-click, subscription/property limits.
10. XSS corpus in property title/description/message/support/agency, CSP browser tests.
11. WebSocket: invalid/expired/revoked JWT, cross-room join/send/history, reconnect after revocation, origin rejection.
12. Dependency gate: production audit/SBOM/license scan в CI; fail build на critical/high runtime.
13. Infrastructure: TLS/header tests, external port allowlist, Redis/PostgreSQL auth, backup restore drill.

## 13. Приоритетный план исправлений

### До любого публичного deploy (P0)

1. **SEC-001/008:** обновить Next и frontend runtime dependency graph; повторить production build/audit/regression.
2. **SEC-002:** закрыть выдачу admin password hash, добавить response-contract tests, затем принудительно ротировать admin passwords при признаках exposure.
3. **SEC-003/004:** унифицировать session revocation и безопасный email-change flow.
4. **SEC-005:** поставить ранние upload limits на приложение и proxy.
5. **SEC-006:** отключить synchronize в production, создать/проверить baseline migrations и restore plan.

### Перед beta (P1)

6. Перевести auth storage к HttpOnly/BFF либо минимум внедрить строгую CSP/headers и усилить admin origin (SEC-007/021).
7. Исправить verification/account-lock flows (SEC-009/010/011).
8. Добавить pagination/caps/throttle/cache и исправить agency normalization/view dedup (SEC-013–016).
9. Добавить DB unique constraints/idempotency и fine-grained admin RBAC (SEC-019/020).
10. Зафиксировать и проверить Redis/PostgreSQL network/TLS/ACL (SEC-017/018).

### Hardening после blockers (P2)

11. Унифицировать admin ValidationPipe/env schema, image content validation.
12. Очистить logging, JWT key migration logic и dev dependency advisories.
13. Добавить CI security gates, SBOM, DAST staging, secret scanner, backup restore drill и alerting.

## 14. Launch blockers

1. CRITICAL Next runtime advisories (SEC-001).
2. Admin password hash в API response (SEC-002).
3. Неотзываемые сессии после account credential changes (SEC-003/004).
4. Memory-exhaustion uploads (SEC-005).
5. `synchronize:true` без migrations/rollback/restore proof (SEC-006).
6. Не подтверждены production TLS/network controls для PostgreSQL/Redis и HTTP security headers.

## 15. Выполненные команды и результаты

- `rg --files`, targeted `rg -n` по guards/controllers/services/entities/SQL/HTML/URL sinks — ручной inventory и evidence.
- `git status --short` — существовавшее пользовательское изменение `apps/web/next.config.ts` обнаружено и не тронуто.
- `git ls-files` / `git log --all` по env paths — env files не tracked; известные env paths в history не найдены.
- High-confidence `git grep` по истории — совпадения только в прежних generated `.next-backup` trace files; полного secret scan не заменяет.
- `npm audit --json`, `npm audit --omit=dev --json` — результаты зафиксированы в разделах 1/9.
- `npm ls next axios sharp follow-redirects`, `npm ls typeorm multer ioredis jsonwebtoken` — фактически установленные версии проверены.
- `rg --files | rg -i migrat` — migration files не найдены.
- Test inventory — найдено 6 test files (2 e2e skeleton/sets и unit tests AI/chat/WS guard/auth-session); coverage security-critical flows недостаточно.
- Exploits, production scans, database mutations, email sends, Cloudinary/OpenAI calls, builds, migrations и tests с реальными данными **не выполнялись**.

## 16. Итоговая оценка готовности

По измеряемому критерию «нет открытых CRITICAL/HIGH runtime/security defects и есть управляемые migrations/restore» проект критерий **не проходит**: 1 CRITICAL и 7 HIGH, из которых большинство подтверждены текущим кодом/lockfile. Публичный запуск следует отложить до закрытия launch blockers и прохождения перечисленных regression/security tests. При этом фундаментальные механизмы — параметризация SQL, owner checks, JWT revocation primitives, Google OAuth state, WS room authorization, strict user DTO validation и transactional BOOST — уже реализованы заметно лучше среднего и дают хорошую основу для безопасного исправления без удаления существующей функциональности.
