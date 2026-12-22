# Карта проекта «Связь Есть»

Актуальная карта маршрутов и файлов. Генерируется вручную по коду;
после изменения роутов — править этот документ.

## Общая схема

```text
Браузер (apps/web, :5173)
   │  DataGateway: DemoGateway (по умолчанию) или HttpGateway (VITE_API_MODE=http)
   ▼
Сервер (apps/api, :3001)
   │  NestJS, zod-контракты packages/contracts, оценка packages/domain
   ▼
PostgreSQL 16 (docker-compose, :5433)
```

## Клиентские маршруты (React Router, `app/App.tsx`)

| Маршрут | Экран | Компонент (FSD) | Доступ | US |
|---|---|---|---|---|
| `/` | Карта зон + фильтры + карточка зоны | `pages/map/MapPage` | все (гость без входа) | US-01–04, 11 |
| `/test` | Тест связи: подготовка → замер → результат/очередь | `pages/test/TestPage` | все (гость — замер без входа) | US-06–07, 12, 17 |
| `/login` | Вход через провайдера (или dev-вход) | `pages/login/LoginPage` | гость (демо-режим) | US-05 |
| `/me` | Мои записи + удаление вклада/аккаунта | `pages/my-observations/MyObservationsPage` | участник | US-10 |
| `/admin` | Модерация: записи, скрытие/восстановление, журнал | `pages/moderation/ModerationPage` | администратор (роут-гард + проверка на сервере) | US-09 |
| `*` (любой иной) | редирект на карту | `pages/map/MapPage` | все | — |

Правила методики — не роут, а модалка `widgets/methodology/MethodologyModal`,
открывается кнопкой «Как рассчитывается связь» в шапке (US-08).
Вход в http-режиме — прямой редирект на `/auth/yandex` из шапки.

Состояние карты/фильтров живёт в URL (`?op=&net=&env=&prof=&days=&cell=`) —
переживает переходы между экранами.

## Серверные endpoints (`apps/api`, база `/`, авторизация — cookie `sid`)

### Вход и сессии (ADR-004)

| Метод | Путь | Назначение | Доступ |
|---|---|---|---|
| GET | `/auth/yandex` | редирект на Яндекс ID (code flow) | все |
| GET | `/auth/yandex/callback?code&state` | обмен кода → upsert пользователя → сессия | все |
| POST | `/auth/dev-login {role}` | dev-вход (только `ENABLE_DEV_LOGIN=1`) | все |
| POST | `/auth/logout` | отзыв сессии (`revoked_at`, мгновенно) | авторизованный |
| GET | `/auth/me` | кто залогинен (`{userId, role}`) | — |

### Данные карты и наблюдений

| Метод | Путь | Назначение | Доступ |
|---|---|---|---|
| GET | `/grid` | параметры сетки пилота (`GridConfig`) | все |
| GET | `/catalog` | операторы, условия, причины модерации | все |
| GET | `/map/cells?op&net&env&prof&days&west..north` | зоны: GeoJSON со статусами (`evaluateCell` на сервере) | все |
| GET | `/cells/:id/summary` | карточка одной зоны | все |
| POST | `/observations` | приём замера/события ошибки; автор из сессии, гость → NULL; идемпотентно по `attempt_id`; токен в `X-Attempt-Token` | все (гость включительно) |
| POST | `/test-sessions` | «билет» на измерение: `attemptToken` + лимиты трафика/времени | все |

### Свои записи и аккаунт (US-10)

| Метод | Путь | Назначение | Доступ |
|---|---|---|---|
| GET | `/me/observations` | свои записи | участник |
| POST | `/me/observations/:id/delete` | удалить свой вклад (+ журнал) | владелец записи |
| POST | `/me/account/delete` | удалить аккаунт: записи обезличиваются (`author_id → NULL`), сессии и пользователь удаляются | владелец |

### Модерация (US-09, роль admin проверяется на сервере)

| Метод | Путь | Назначение | Доступ |
|---|---|---|---|
| GET | `/admin/observations` | последние записи для панели | admin |
| POST | `/admin/observations/:id/hide` | скрыть (причина `reasonCode` обязательна) | admin |
| POST | `/admin/observations/:id/restore` | восстановить | admin |
| GET | `/admin/journal` | журнал решений (NFR-09) | admin |

## Карта файлов (FSD, `apps/web/src`)

```text
app/App.tsx                 роутинг, шапка, автодоставка очереди при старте
pages/<scenario>/           экраны (см. таблицу маршрутов)
widgets/map/                MapCanvas, Legend*, LegendControl, ZoneCard*, FiltersPanel
widgets/header/             DemoMenu, DemoRoleSwitch, QueueBadge (все PascalCase)
features/test-run/          simulator (демо-замер), queue (+тесты), delivery
shared/api/                 api.ts (axios), gateway.ts (switch Demo|Http),
                            DemoGateway, DemoStore, HttpGateway
shared/app-state/           appState (роль/версия), roles.ts (useRole, isGuest/isAdmin)
shared/filters/ labels/     URL-состояние фильтров; подписи статусов/сетей
```

## Карта файлов (`apps/api/src`)

```text
main.ts, app.module.ts      bootstrap, CORS (:3001 → :5173), регистрация контроллеров
config.ts, db.ts            окружение; пул PostgreSQL + runner миграций
session.ts                  opaque-кука: hash(token), проверка, отзыв (ADR-004)
auth.controller.ts          Яндекс ID code flow + dev-login + logout + /me
observations.controller.ts  приём наблюдений (zod strict, идемпотентность, транзакция)
misc.controller.ts          grid, catalog, cells/:id/summary, test-sessions, me/*
admin.controller.ts         список записей, hide/restore (роль!), journal
map.controller.ts           /map/cells: наблюдения из БД → evaluateCell → GeoJSON
migrations/                 001 (users, observations, receipts, sessions, moderation_actions),
                            002 (test_sessions, reason_code)
```

## Инфраструктура

| Что | Где | Команда |
|---|---|---|
| PostgreSQL 16 | `docker-compose.yml`, порт 5433 | `docker compose up -d` |
| Миграции | `apps/api/migrations/*.sql` | `npm run migrate -w apps/api` |
| Сид демо-данных | `apps/api/src/seed.ts` | `npm run seed -w apps/api` |
| Сервер | `apps/api/src/main.ts`, порт 3001 | `ENABLE_DEV_LOGIN=1 npm run start -w apps/api` |
| Клиент | `apps/web`, порт 5173 | `npm run dev -w apps/web` |
| HTTP-режим клиента | `apps/web/.env.local` | `VITE_API_MODE=http` + `VITE_API_URL=http://localhost:3001` |
