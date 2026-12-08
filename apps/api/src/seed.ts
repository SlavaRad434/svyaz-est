/**
 * Сид демо-данных в PostgreSQL: те же детерминированные сеяные наблюдения,
 * что генерирует клиентский адаптер, но записанные в таблицу observations —
 * серверная карта работает на реальном хранилище. Повторный запуск
 * перезаполняет идемпотентно (ON CONFLICT по attempt_id).
 *
 * Запуск: npm run seed (apps/api)
 */
import { buildDemoObservations, DEMO_GRID } from '@svyaz-est/domain';
import { pool } from './db';

async function seed(): Promise<void> {
  const observations = buildDemoObservations(new Date());
  const client = await pool.connect();
  let processed = 0;
  // Строковые демо-авторы ('demo-green-0', ...) заводятся как пользователи
  // (identity_provider 'demo'), author_id в БД — FK на users.
  const authorIds = new Map<string, string>();
  try {
    await client.query('BEGIN');
    for (const o of observations) {
      const metrics = 'metrics' in o ? o.metrics : undefined;

      let authorDbId: string | null = null;
      if (o.authorId !== null) {
        let dbId = authorIds.get(o.authorId);
        if (!dbId) {
          const upserted = await client.query<{ id: string }>(
            `INSERT INTO users (identity_provider, provider_subject, role)
             VALUES ('demo', $1, 'member')
             ON CONFLICT (identity_provider, provider_subject) DO UPDATE
               SET provider_subject = EXCLUDED.provider_subject
             RETURNING id`,
            [o.authorId],
          );
          dbId = upserted.rows[0]!.id;
          authorIds.set(o.authorId, dbId);
        }
        authorDbId = dbId;
      }

      await client.query(
        `INSERT INTO observations (
           attempt_id, author_id, cell_id, grid_version, kind, occurred_at,
           status, operator_id, network_type, transport, vpn, environment,
           download_mbps, upload_mbps, rtt_ms, test_session_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         ON CONFLICT (attempt_id) DO NOTHING`,
        [
          o.attemptId,
          authorDbId,
          o.cellId,
          o.gridVersion ?? DEMO_GRID.gridVersion,
          o.kind,
          o.occurredAt,
          o.status,
          o.operatorId,
          o.networkType,
          o.transport,
          o.vpn,
          o.environment,
          metrics?.downloadMbps ?? null,
          metrics?.uploadMbps ?? null,
          metrics?.rttMs ?? null,
          o.testSessionId,
        ],
      );
      processed += 1;
    }
    await client.query('COMMIT');
    console.log(
      `сид применён: обработано ${processed} наблюдений, авторов ${authorIds.size} (демо-набор Ижевска)`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((error) => {
  console.error('ошибка сида:', error);
  process.exit(1);
});
