/**
 * Остальные ручки контракта DataGateway: сетка, справочник, карточка зоны,
 * тестовые сессии («билеты» на измерение), свои записи и удаление
 * аккаунта (US-10).
 */
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import {
  buildDemoCatalog,
  DEMO_GRID,
  evaluateCell,
  type EvaluationObservation,
} from '@svyaz-est/domain';
import type { CellFilters, VpnStatus } from '@svyaz-est/contracts';
import { createTestSessionInputSchema } from '@svyaz-est/contracts';
import { pool } from './db';
import { getSessionUser, hashToken } from './session';
import { config } from './config';

const DEMO_METHOD_VERSION = '1';
const DEMO_SERVER_ID = 'api-1';
const DEMO_DURATION_MS = 30_000;
const DEMO_ACCEPT_MS = 5 * 60_000;
const DEMO_TRAFFIC_LIMIT = 10 * 1024 * 1024;

interface SummaryQuery {
  days?: string;
  operatorId?: string;
  networkType?: string;
  environment?: string;
  profileCode?: string;
}

function filtersFromQuery(query: SummaryQuery): CellFilters {
  const days = Math.min(30, Math.max(1, Number(query.days ?? 30)));
  return {
    operatorId: query.operatorId ?? 'operator-mts',
    networkType: (query.networkType as CellFilters['networkType']) ?? '4g',
    environment: (query.environment as CellFilters['environment']) ?? 'outdoor',
    profileCode: (query.profileCode as CellFilters['profileCode']) ?? 'basic',
    periodFrom: new Date(Date.now() - days * 86_400_000).toISOString(),
    periodTo: new Date().toISOString(),
  };
}

function rowToObservation(row: Record<string, unknown>): EvaluationObservation | null {
  const common = {
    id: row.id as string,
    kind: (row.kind === 'failure-event' ? 'failure-event' : 'measurement') as
      | 'failure-event'
      | 'measurement',
    attemptId: row.attempt_id as string,
    testSessionId: (row.test_session_id as string | null) ?? null,
    authorId: (row.author_id as string | null) ?? null,
    cellId: row.cell_id as string,
    occurredAt: (row.occurred_at as Date).toISOString(),
    status: (row.status === 'hidden' ? 'hidden' : 'active') as 'hidden' | 'active',
    operatorId: (row.operator_id as string | null) ?? null,
    networkType: row.network_type as EvaluationObservation['networkType'],
    transport: row.transport as EvaluationObservation['transport'],
    vpn: row.vpn as VpnStatus,
    environment: row.environment as EvaluationObservation['environment'],
  };
  if (common.kind === 'failure-event') {
    return common;
  }
  if (row.download_mbps === null || row.upload_mbps === null || row.rtt_ms === null) {
    return null;
  }
  return {
    ...common,
    metrics: {
      downloadMbps: row.download_mbps as number,
      uploadMbps: row.upload_mbps as number,
      rttMs: row.rtt_ms as number,
    },
  };
}

const OBSERVATION_SELECT = `SELECT id, kind, attempt_id, test_session_id, author_id,
    cell_id, grid_version, occurred_at, status, operator_id, network_type,
    transport, vpn, environment, download_mbps, upload_mbps, rtt_ms
  FROM observations`;

@Controller()
export class MiscController {
  /** Параметры сетки (ADR-002: фиксированная базовая сетка на сервере). */
  @Get('grid')
  grid(@Res() res: Response): void {
    res.json(DEMO_GRID);
  }

  /** Справочники: операторы, условия, причины модерации. */
  @Get('catalog')
  catalog(@Res() res: Response): void {
    res.json(buildDemoCatalog(DEMO_GRID.gridVersion));
  }

  /** Карточка зоны (US-04): оценка одной ячейки по фильтрам запроса. */
  @Get('cells/:id/summary')
  async cellSummary(
    @Param('id') cellId: string,
    @Query() query: SummaryQuery,
    @Res() res: Response,
  ): Promise<void> {
    const filters = filtersFromQuery(query);
    const rows = await pool.query(
      `${OBSERVATION_SELECT}
        WHERE cell_id = $1 AND occurred_at > $2 AND occurred_at <= $3`,
      [cellId, filters.periodFrom, filters.periodTo],
    );
    const observations: EvaluationObservation[] = [];
    for (const row of rows.rows) {
      const observation = rowToObservation(row);
      if (observation) {
        observations.push(observation);
      }
    }
    res.json(
      evaluateCell({
        cellId,
        gridVersion: DEMO_GRID.gridVersion,
        observations,
        filters,
        now: filters.periodTo,
      }),
    );
  }

  /**
   * Тестовая сессия — «билет» на измерение (US-06, NFR-11): сервер выдаёт
   * attemptToken (клиент хранит и прикладывает к отправке), лимиты
   * трафика и времени. Авторство фиксируется в момент выдачи.
   */
  @Post('test-sessions')
  @HttpCode(201)
  async createTestSession(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: unknown,
  ): Promise<void> {
    const parsed = createTestSessionInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'невалидная заявка',
      });
    }
    const user = await getSessionUser(req);
    const attemptToken = randomBytes(32).toString('base64url');
    const now = Date.now();
    const trafficLimit = Math.min(parsed.data.trafficLimitBytes, DEMO_TRAFFIC_LIMIT);
    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO test_sessions (
         user_id, attempt_id, attempt_token_hash, accept_until,
         method_version, server_id, expires_at, traffic_limit_bytes
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (attempt_id) DO UPDATE SET started_at = test_sessions.started_at
       RETURNING id`,
      [
        user?.userId ?? null,
        parsed.data.attemptId,
        hashToken(attemptToken),
        new Date(now + DEMO_ACCEPT_MS),
        DEMO_METHOD_VERSION,
        DEMO_SERVER_ID,
        new Date(now + DEMO_DURATION_MS),
        trafficLimit,
      ],
    );
    res.status(201).json({
      id: inserted.rows[0]!.id,
      attemptId: parsed.data.attemptId,
      authorKind: user ? ('member' as const) : ('guest' as const),
      methodVersion: DEMO_METHOD_VERSION,
      serverId: DEMO_SERVER_ID,
      expiresAt: new Date(now + DEMO_DURATION_MS).toISOString(),
      acceptUntil: new Date(now + DEMO_ACCEPT_MS).toISOString(),
      trafficLimitBytes: trafficLimit,
      durationLimitMs: DEMO_DURATION_MS,
      // Токен попытки возвращается клиенту для подписи отправки (прототип;
      // хранится на сервере только как хэш).
      attemptToken,
    });
  }

  /** Свои записи участника (US-10). */
  @Get('me/observations')
  async myObservations(@Req() req: Request, @Res() res: Response): Promise<void> {
    const user = await getSessionUser(req);
    if (!user) {
      throw new UnauthorizedException({ error: 'UNAUTHORIZED', message: 'требуется вход' });
    }
    const rows = await pool.query(
      `SELECT id, cell_id, kind, status, occurred_at,
              download_mbps, upload_mbps, rtt_ms
         FROM observations
        WHERE author_id = $1
        ORDER BY occurred_at DESC
        LIMIT 200`,
      [user.userId],
    );
    res.json({
      observations: rows.rows.map((row) => ({
        id: row.id,
        cellId: row.cell_id,
        kind: row.kind,
        status: row.status,
        occurredAt: (row.occurred_at as Date).toISOString(),
        downloadMbps: row.download_mbps,
        uploadMbps: row.upload_mbps,
        rttMs: row.rtt_ms,
      })),
    });
  }

  /** Удалить свой вклад (US-10): владелец проверяется по сессии. */
  @Post('me/observations/:id/delete')
  @HttpCode(200)
  async deleteObservation(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
  ): Promise<void> {
    const user = await getSessionUser(req);
    if (!user) {
      throw new UnauthorizedException({ error: 'UNAUTHORIZED', message: 'требуется вход' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const owned = await client.query<{ id: string }>(
        'SELECT id FROM observations WHERE id = $1 AND author_id = $2',
        [id, user.userId],
      );
      if (owned.rows.length === 0) {
        await client.query('ROLLBACK');
        throw new NotFoundException({ error: 'NOT_FOUND', message: 'запись не найдена' });
      }
      await client.query('DELETE FROM observations WHERE id = $1', [id]);
      await client.query(
        `INSERT INTO moderation_actions
           (target_type, target_id, observation_id, moderator_id, action, reason, reason_code)
         VALUES ('observation', $1::text, $2::uuid, $3::uuid, 'delete', 'удалено владельцем', 'USER_REQUEST')`,
        [id, id, user.userId],
      );
      await client.query('COMMIT');
      res.json({ ok: true });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** Удалить аккаунт и все свои записи (US-10, NFR-05). */
  @Post('me/account/delete')
  @HttpCode(200)
  async deleteAccount(@Req() req: Request, @Res() res: Response): Promise<void> {
    const user = await getSessionUser(req);
    if (!user) {
      throw new UnauthorizedException({ error: 'UNAUTHORIZED', message: 'требуется вход' });
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Записи обезличиваются (author_id → NULL), а не удаляются: агрегаты
      // сохраняют ценность, личная связь теряется (NFR-05).
      await client.query('UPDATE observations SET author_id = NULL WHERE author_id = $1', [
        user.userId,
      ]);
      await client.query(
        `INSERT INTO moderation_actions
           (target_type, target_id, moderator_id, action, reason, reason_code)
         VALUES ('account', $1::text, $2::uuid, 'delete', 'удаление аккаунта владельцем', 'USER_REQUEST')`,
        [user.userId, user.userId],
      );
      await client.query('DELETE FROM sessions WHERE user_id = $1', [user.userId]);
      await client.query('DELETE FROM users WHERE id = $1', [user.userId]);
      await client.query('COMMIT');
      // Сессия удалена из БД — кука мертва (lookup не найдёт).
      res.clearCookie(config.sessionCookieName, { path: '/' });
      res.json({ requestId: randomBytes(16).toString('hex'), status: 'accepted' });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
