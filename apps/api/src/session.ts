/**
 * Сессии: opaque-токен в httpOnly-куке, в БД — только SHA-256 хэш
 * (ADR-004). Отзыв мгновенный: revoked_at проверяется при каждом запросе.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { parse as parseCookie } from 'cookie';
import { pool } from './db';
import { config } from './config';

export interface SessionUser {
  userId: string;
  role: 'member' | 'admin';
  identityProvider: string;
  providerSubject: string;
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Создать сессию и поставить куку. Возвращает сам токен (для отладки). */
export async function createSession(res: Response, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + config.sessionTtlMs);
  await pool.query(
    'INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [userId, hashToken(token), expiresAt],
  );
  res.cookie(config.sessionCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    // Secure ставится на HTTPS; локальная разработка — http, поэтому off.
    secure: false,
    maxAge: config.sessionTtlMs,
    path: '/',
  });
  return token;
}

/** Найти пользователя по сессионной куке. Нет/истекла/отозвана — null. */
export async function getSessionUser(req: Request): Promise<SessionUser | null> {
  const cookies = parseCookie(req.headers.cookie ?? '');
  const token = cookies[config.sessionCookieName];
  if (!token) {
    return null;
  }
  const result = await pool.query<{
    user_id: string;
    role: string;
    identity_provider: string;
    provider_subject: string;
  }>(
    `SELECT u.id AS user_id, u.role, u.identity_provider, u.provider_subject
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.revoked_at IS NULL
        AND s.expires_at > now()`,
    [hashToken(token)],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    userId: row.user_id,
    role: row.role === 'admin' ? 'admin' : 'member',
    identityProvider: row.identity_provider,
    providerSubject: row.provider_subject,
  };
}

/** Выход: пометить сессию отозванной (мгновенно), очистить куку. */
export async function revokeSession(req: Request, res: Response): Promise<void> {
  const cookies = parseCookie(req.headers.cookie ?? '');
  const token = cookies[config.sessionCookieName];
  if (token) {
    await pool.query(
      'UPDATE sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
      [hashToken(token)],
    );
  }
  res.clearCookie(config.sessionCookieName, { path: '/' });
}
