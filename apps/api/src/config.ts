export const config = {
  port: Number(process.env.PORT ?? 3001),
  databaseUrl:
    process.env.DATABASE_URL ?? 'postgres://svyazest:svyazest@localhost:5433/svyazest',


  yandexClientId: process.env.YANDEX_CLIENT_ID ?? '',
  yandexClientSecret: process.env.YANDEX_CLIENT_SECRET ?? '',
  yandexRedirectUri:
    process.env.YANDEX_REDIRECT_URI ?? 'http://localhost:3001/auth/yandex/callback',

  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  sessionCookieName: 'sid',
    sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
};

export const yandexConfigured =
  config.yandexClientId !== '' && config.yandexClientSecret !== '';
