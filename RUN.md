# Как запустить проект «Связь Есть»

Полный запуск: фронтенд + API + PostgreSQL.

Требования: **Node.js ≥ 20**, **Docker** (для PostgreSQL), npm 9+.

## 1. Установить зависимости

```sh
npm install
```

## 2. Поднять базу

```sh
docker compose up -d          # postgres:16 на порту 5433 (user/pass/db: svyazest)
```

## 3. Настроить и запустить API

```sh
cp apps/api/.env.example apps/api/.env       # значения по умолчанию рабочие

npm run migrate --workspace @svyaz-est/api   # применить миграции
cd apps/api && npx tsx src/seed.ts           # сид наблюдений (~20k)
npm run dev --workspace @svyaz-est/api       # сервер на http://localhost:3001
```

Без ключей Яндекса (`YANDEX_CLIENT_ID`/`YANDEX_CLIENT_SECRET` пустые) вход
выполняется через dev-вход `POST /auth/dev-login` (переключатель
`ENABLE_DEV_LOGIN=1`). Реальные ключи — в кабинете Яндекс ID
(«Вход через внешние сервисы»).

## 4. Запустить фронтенд

```sh
cp apps/web/.env.example apps/web/.env.local
# в .env.local должно быть:
#   VITE_API_MODE=http
#   VITE_API_URL=http://localhost:3001
#   VITE_YMAPS_API_KEY=<ключ Яндекс Карт — иначе карта не загрузится>
npm run dev --workspace @svyaz-est/web       # http://localhost:5173
```

Ключ карты: https://developer.tech.yandex.ru/

## Проверка

- Открыть http://localhost:5173, войти (dev-вход), на карте должны быть зелёные зоны.
- `npm run check` — lint + typecheck + тесты + сборка всех воркспейсов.

## Порты по умолчанию

Фронт `:5173` · API `:3001` · PostgreSQL `:5433` (данные в docker-томе `svyazest-pgdata`,
кука сессии `sid`, срок 30 дней).
