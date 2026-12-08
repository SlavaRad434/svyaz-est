/**
 * Модерация (US-09) и журнал решений. Права проверяются на сервере
 * независимо от видимости кнопок (NFR-04): роль admin берётся из сессии
 * в БД, а не из запроса. Каждое решение пишется в moderation_actions
 * (единый журнал ADR-005 старой ER-редакции → сейчас §4 architecture.md).
 */
import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { buildDemoCatalog, DEMO_GRID } from '@svyaz-est/domain';
import { pool } from './db';
import { getSessionUser, type SessionUser } from './session';

async function requireAdmin(req: Request): Promise<SessionUser> {
  const user = await getSessionUser(req);
  if (!user) {
    throw new ForbiddenException({ error: 'UNAUTHORIZED', message: 'нет сессии' });
  }
  if (user.role !== 'admin') {
    // Отрицательный тест NFR-04: запрос с чужой/не-админской сессией — 403.
    throw new ForbiddenException({ error: 'FORBIDDEN', message: 'требуется роль admin' });
  }
  return user;
}

@Controller('admin')
export class AdminController {
  /** Список последних наблюдений для панели модерации. */
  @Get('observations')
  async list(@Req() req: Request, @Res() res: Response): Promise<void> {
    await requireAdmin(req);
    const result = await pool.query(
      `SELECT o.id, o.cell_id, o.grid_version, o.kind, o.occurred_at,
              o.status, o.operator_id, o.network_type, o.download_mbps,
              o.upload_mbps, o.rtt_ms, o.error_code, u.provider_subject AS author
         FROM observations o
         LEFT JOIN users u ON u.id = o.author_id
        ORDER BY o.occurred_at DESC
        LIMIT 100`,
    );
    res.json({ observations: result.rows });
  }

  /** Скрыть запись (только admin). Пересчёт зоны делает клиент/агрегатор. */
  @Post('observations/:id/hide')
  @HttpCode(200)
  async hide(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
    @Body() body: { reasonCode?: string },
  ): Promise<void> {
    await this.moderate(req, res, id, 'hide', body.reasonCode ?? '');
  }

  /** Восстановить запись (только admin). */
  @Post('observations/:id/restore')
  @HttpCode(200)
  async restore(
    @Req() req: Request,
    @Res() res: Response,
    @Param('id') id: string,
    @Body() body: { reasonCode?: string },
  ): Promise<void> {
    await this.moderate(req, res, id, 'restore', body.reasonCode ?? '');
  }

  /** Журнал решений модерации (NFR-09). */
  @Get('journal')
  async journal(@Req() req: Request, @Res() res: Response): Promise<void> {
    await requireAdmin(req);
    const rows = await pool.query(
      `SELECT id, observation_id, moderator_id, action, reason_code, reason, created_at
         FROM moderation_actions
        WHERE action IN ('hide', 'restore')
        ORDER BY created_at DESC
        LIMIT 100`,
    );
    res.json({
      entries: rows.rows.map((row) => ({
        id: row.id,
        observationId: row.observation_id,
        moderatorId: row.moderator_id,
        action: row.action,
        reasonCode: row.reason_code,
        reasonLabel: row.reason,
        createdAt: (row.created_at as Date).toISOString(),
      })),
    });
  }

  private async moderate(
    req: Request,
    res: Response,
    id: string,
    action: 'hide' | 'restore',
    reasonCode: string,
  ): Promise<void> {
    const admin = await requireAdmin(req);
    const reasons = buildDemoCatalog(DEMO_GRID.gridVersion).moderationReasons;
    const label = reasons.find((r) => r.code === reasonCode)?.label ?? 'не указана';
    if (!/^[0-9a-fA-F-]{36}$/.test(id)) {
      throw new BadRequestException({ error: 'VALIDATION_ERROR', message: 'неверный id' });
    }
    const nextStatus = action === 'hide' ? 'hidden' : 'active';
    // Причина обязательна и пишется в журнал вместе с решением (US-09).
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const updated = await client.query<{ cell_id: string }>(
        'UPDATE observations SET status = $2 WHERE id = $1 RETURNING cell_id',
        [id, nextStatus],
      );
      if (updated.rows.length === 0) {
        await client.query('ROLLBACK');
        throw new NotFoundException({ error: 'NOT_FOUND', message: 'наблюдение не найдено' });
      }
      await client.query(
        `INSERT INTO moderation_actions
           (target_type, target_id, observation_id, moderator_id, action, reason, reason_code)
         VALUES ('observation', $1::text, $2::uuid, $3::uuid, $4, $5, $6)`,
        [id, id, admin.userId, action, label, reasonCode],
      );
      await client.query('COMMIT');
      res.json({ ok: true, id, status: nextStatus, cellId: updated.rows[0]!.cell_id });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
