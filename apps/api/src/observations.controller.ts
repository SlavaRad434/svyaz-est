/**
 * Приём наблюдений (ADR-002/003): валидация входа zod-схемами из
 * packages/contracts (тот же контракт, что валидирует демо-адаптер),
 * авторство берётся из сессии — поле authorId в схеме отсутствует
 * физически, гость сохраняется с author_id = NULL (US-06, US-11).
 */
import { BadRequestException, Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  failureEventInputSchema,
  measurementInputSchema,
} from '@svyaz-est/contracts';
import { pool } from './db';
import { getSessionUser } from './session';

type AnyInput = Record<string, unknown>;

@Controller('observations')
export class ObservationsController {
  @Post()
  @HttpCode(201)
  async submit(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: AnyInput,
  ): Promise<void> {
    // Kind определяется формой DTO: событие ошибки содержит stage/errorCode.
    const isFailure = 'stage' in body;
    const parsed = isFailure
      ? failureEventInputSchema.safeParse(body)
      : measurementInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'невалидная запись',
      });
    }
    const user = await getSessionUser(req);
    const input = parsed.data as AnyInput;

    // Атомарная запись (ADR-002): замер + квитанция в одной транзакции.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO observations (
           attempt_id, author_id, cell_id, grid_version, kind, occurred_at,
           status, operator_id, network_type, transport, vpn, environment,
           download_mbps, upload_mbps, rtt_ms, source, input_method,
           method_version, metadata_provenance, test_session_id,
           stage, error_code, failure_metadata
         ) VALUES (
           $1,$2,$3,$4,$5,$6,'active',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22
         )
         ON CONFLICT (attempt_id) DO UPDATE SET submitted_at = observations.submitted_at
         RETURNING id`,
        [
          input.attemptId,
          user?.userId ?? null, // гость: author_id = NULL (ADR-004)
          input.cellId,
          input.gridVersion,
          isFailure ? 'failure-event' : 'measurement',
          input.occurredAt,
          input.operatorId ?? null,
          input.networkType,
          input.transport,
          input.vpn,
          input.environment,
          isFailure ? null : (input as AnyInput).downloadMbps,
          isFailure ? null : (input as AnyInput).uploadMbps,
          isFailure ? null : (input as AnyInput).rttMs,
          (input as AnyInput).source ?? null,
          (input as AnyInput).inputMethod ?? null,
          input.methodVersion ?? null,
          (input as AnyInput).metadataProvenance
            ? JSON.stringify((input as AnyInput).metadataProvenance)
            : null,
          input.testSessionId ?? null,
          isFailure ? (input as AnyInput).stage : null,
          isFailure ? (input as AnyInput).errorCode : null,
          isFailure && (input as AnyInput).metadata
            ? JSON.stringify((input as AnyInput).metadata)
            : null,
        ],
      );
      const observationId = inserted.rows[0]!.id;
      // Квитанция как подтверждение приёма (идемпотентность: повтор
      // с тем же attempt_id вернёт ту же запись, дубля нет — US-12).
      await client.query(
        `INSERT INTO receipts (observation_id) VALUES ($1) ON CONFLICT (observation_id) DO NOTHING`,
        [observationId],
      );
      await client.query('COMMIT');
      res.status(201).json({
        id: observationId,
        attemptId: input.attemptId,
        kind: isFailure ? 'failure-event' : 'measurement',
        status: 'accepted',
        submittedAt: new Date().toISOString(),
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}
