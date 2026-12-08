/**
 * Конфигурация сервера из окружения. Значения по умолчанию — для локальной
 * разработки; реальные ключи Яндекса передаются через .env (apps/api/.env).
 */
export const config = {
  port: Number(process.env.PORT ?? 3001),
  databaseUrl:
    process.env.DATABASE_URL ?? 'postgres://svyazest:svyazest@localhost:5433/svyazest',
  // OAuth Яндекс ID (authorization code flow). Пока ключей нет, вход
  // выполняется через POST /auth/dev-login (см. auth.controller.ts).
  yandexClientId: process.env.YANDEX_CLIENT_ID ?? '',
  yandexClientSecret: process.env.YANDEX_CLIENT_SECRET ?? '',
  yandexRedirectUri:
    process.env.YANDEX_REDIRECT_URI ?? 'http://localhost:3001/auth/yandex/callback',
  // Разрешённый источник клиентского приложения (для CORS и куки).
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  sessionCookieName: 'sid',
  /** Срок сессии: 30 дней (ADR-004, «Последствия»). */
  sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
};

/** Провайдер входа настроен? Без ключей Яндекса доступен только dev-login. */
export const yandexConfigured =
  config.yandexClientId !== '' && config.yandexClientSecret !== '';
