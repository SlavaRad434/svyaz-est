/**
 * Вход через внешний провайдер (ADR-004) + dev-вход для локальной разработки.
 *
 * Yandex ID, authorization code flow: браузер → /auth/yandex → Яндекс
 * (пользователь вводит пароль ТАМ) → /auth/yandex/callback?code → сервер
 * обменивает code+client_secret на токены, достаёт sub, upsert пользователя,
 * выдаёт собственную opaque-куку. Токены Яндекса живут только на сервере
 * в течение обмена.
 *
 * Без настроенных ключей Яндекса доступен POST /auth/dev-login — вход
 * демо-пользователем с нужной ролью (для показа сессий и модерации).
 */
import { randomBytes } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { parse as parseCookie } from 'cookie';
import { pool } from './db';
import { config, yandexConfigured } from './config';
import { createSession, getSessionUser, revokeSession } from './session';

const AUTH_STATE_COOKIE = 'oauth_state';

interface UserInfo {
  /** Постоянный идентификатор пользователя у провайдера. */
  id: string;
  login?: string;
}

/** Обмен code на токены Яндекса и профиль пользователя (серверный канал). */
async function exchangeCode(code: string): Promise<UserInfo> {
  const tokenResponse = await fetch('https://oauth.yandex.ru/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: config.yandexClientId,
      client_secret: config.yandexClientSecret,
    }),
  });
  if (!tokenResponse.ok) {
    throw new Error(`обмен кода не удался: ${tokenResponse.status}`);
  }
  const token = (await tokenResponse.json()) as { access_token?: string };
  if (!token.access_token) {
    throw new Error('в ответе Яндекса нет access_token');
  }
  const infoResponse = await fetch('https://login.yandex.ru/info?format=json', {
    headers: { Authorization: `OAuth ${token.access_token}` },
  });
  if (!infoResponse.ok) {
    throw new Error(`профиль Яндекса не получен: ${infoResponse.status}`);
  }
  const info = (await infoResponse.json()) as UserInfo;
  if (!info.id) {
    throw new Error('в профиле Яндекса нет идентификатора');
  }
  return info;
}

async function upsertUser(
  provider: string,
  subject: string,
  role: 'member' | 'admin' = 'member',
): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO users (identity_provider, provider_subject, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (identity_provider, provider_subject) DO UPDATE SET role = $3
     RETURNING id`,
    [provider, subject, role],
  );
  return result.rows[0]!.id;
}

@Controller('auth')
export class AuthController {
  /** Шаг 1: отправить браузер на Яндекс. */
  @Get('yandex')
  start(@Res() res: Response): void {
    if (!yandexConfigured) {
      res.status(503).json({
        error: 'YANDEX_NOT_CONFIGURED',
        message:
          'Ключи Яндекса не настроены (apps/api/.env). Для локальной разработки используйте POST /auth/dev-login.',
      });
      return;
    }
    const state = randomBytes(16).toString('hex');
    res.cookie(AUTH_STATE_COOKIE, state, { httpOnly: true, maxAge: 10 * 60_000, path: '/' });
    const authorizeUrl = new URL('https://oauth.yandex.ru/authorize');
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('client_id', config.yandexClientId);
    authorizeUrl.searchParams.set('redirect_uri', config.yandexRedirectUri);
    authorizeUrl.searchParams.set('state', state);
    authorizeUrl.searchParams.set('force_confirm', 'no');
    res.redirect(authorizeUrl.toString());
  }

  /** Шаг 4–9: callback — обмен кода, upsert пользователя, наша сессия. */
  @Get('yandex/callback')
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const expectedState = parseCookie(req.headers.cookie ?? '')[AUTH_STATE_COOKIE];
    res.clearCookie(AUTH_STATE_COOKIE, { path: '/' });
    if (!code || !state || !expectedState || state !== expectedState) {
      res.status(400).json({ error: 'AUTH_STATE_MISMATCH', message: 'недействительный state' });
      return;
    }
    try {
      const info = await exchangeCode(code);
      const userId = await upsertUser('yandex', info.id);
      await createSession(res, userId);
      res.redirect(config.webOrigin);
    } catch (error) {
      res.status(502).json({
        error: 'AUTH_EXCHANGE_FAILED',
        message: error instanceof Error ? error.message : 'ошибка обмена кода',
      });
    }
  }

  /**
   * Dev-вход (только для локальной разработки и демонстрации): создаёт/находит
   * демо-пользователя с нужной ролью и выдаёт настоящую сессию. На проде
   * отключается переменной окружения (ENABLE_DEV_LOGIN !== '1').
   */
  @Post('dev-login')
  @HttpCode(200)
  async devLogin(
    @Body() body: { role?: 'member' | 'admin' },
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    if (process.env.ENABLE_DEV_LOGIN !== '1') {
      res.status(403).json({ error: 'DEV_LOGIN_DISABLED', message: 'включается ENABLE_DEV_LOGIN=1' });
      return;
    }
    const role = body.role === 'admin' ? 'admin' : 'member';
    const userId = await upsertUser('dev', `dev-${role}`, role);
    await createSession(res, userId);
    res.json({ ok: true, role });
  }

  /** Выход: мгновенный отзыв сессии (ADR-004: revoked_at). */
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res() res: Response): Promise<void> {
    await revokeSession(req, res);
    res.json({ ok: true });
  }

  /** Кто залогинен (GET /me). */
  @Get('me')
  async me(@Req() req: Request, @Res() res: Response): Promise<void> {
    const user = await getSessionUser(req);
    if (!user) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'нет действующей сессии' });
      return;
    }
    res.json({ userId: user.userId, role: user.role });
  }
}
