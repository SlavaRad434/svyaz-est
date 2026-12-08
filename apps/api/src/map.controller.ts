/**
 * Оценки зон на сервере (US-08): наблюдения читаются из PostgreSQL,
 * строки превращаются в EvaluationObservation и прогоняются через тот же
 * evaluateCell из packages/domain, что использует клиентский демо-адаптер —
 * второй потребитель ядра, обещанный в ADR-001, становится фактом.
 *
 * Сетка фиксированная 250 м (базовая; на сервере только она), окно задаётся
 * bbox'ом видимой области. Сид демо-данных — npm run seed (apps/api).
 */
import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  cellIndexAt,
  cellPolygon,
  DEFAULT_METHODOLOGY,
  DEMO_GRID,
  evaluateCell,
  formatCellId,
  type CellFilters,
  type CellStatus,
  type EvaluationObservation,
  type VpnStatus,
} from '@svyaz-est/domain';
import { pool } from './db';

interface CellQuery {
  west?: string;
  south?: string;
  east?: string;
  north?: string;
  operatorId?: string;
  networkType?: string;
  environment?: string;
  profileCode?: string;
  days?: string;
}

interface ObservationRow {
  id: string;
  kind: string;
  attempt_id: string;
  test_session_id: string | null;
  author_id: string | null;
  cell_id: string;
  grid_version: string;
  occurred_at: Date;
  status: string;
  operator_id: string | null;
  network_type: string;
  transport: string;
  vpn: string;
  environment: string;
  download_mbps: number | null;
  upload_mbps: number | null;
  rtt_ms: number | null;
}

function rowToObservation(row: ObservationRow): EvaluationObservation | null {
  const isFailure = row.kind === 'failure-event';
  const common = {
    id: row.id,
    kind: row.kind === 'failure-event' ? ('failure-event' as const) : ('measurement' as const),
    attemptId: row.attempt_id,
    testSessionId: row.test_session_id,
    authorId: row.author_id,
    cellId: row.cell_id,
    gridVersion: row.grid_version,
    occurredAt: row.occurred_at.toISOString(),
    status: row.status === 'hidden' ? ('hidden' as const) : ('active' as const),
    operatorId: row.operator_id,
    networkType: row.network_type as EvaluationObservation['networkType'],
    transport: row.transport as EvaluationObservation['transport'],
    vpn: row.vpn as VpnStatus,
    environment: row.environment as EvaluationObservation['environment'],
  };
  if (isFailure) {
    return { ...common };
  }
  if (
    row.download_mbps === null ||
    row.upload_mbps === null ||
    row.rtt_ms === null
  ) {
    return null;
  }
  return {
    ...common,
    metrics: {
      downloadMbps: row.download_mbps,
      uploadMbps: row.upload_mbps,
      rttMs: row.rtt_ms,
    },
  };
}

@Controller('map')
export class MapController {
  @Get('cells')
  async cells(@Query() query: CellQuery, @Res() res: Response): Promise<void> {
    const west = Number(query.west ?? DEMO_GRID.pilotBoundary[0]);
    const south = Number(query.south ?? DEMO_GRID.pilotBoundary[1]);
    const east = Number(query.east ?? DEMO_GRID.pilotBoundary[2]);
    const north = Number(query.north ?? DEMO_GRID.pilotBoundary[3]);
    const days = Math.min(30, Math.max(1, Number(query.days ?? 30)));
    const nowIso = new Date().toISOString();
    const periodFromIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    // Дефолты совпадают с клиентскими (apps/web/src/lib/filters.ts):
    // «МТС / 4G / улица / базовая задача», период 30 дней.
    const filters: CellFilters = {
      operatorId: query.operatorId ?? 'operator-mts',
      networkType: (query.networkType as CellFilters['networkType']) ?? '4g',
      environment: (query.environment as CellFilters['environment']) ?? 'outdoor',
      profileCode: (query.profileCode as CellFilters['profileCode']) ?? 'basic',
      periodFrom: periodFromIso,
      periodTo: nowIso,
    };

    const dbRows = await pool.query<ObservationRow>(
      `SELECT id, kind, attempt_id, test_session_id, author_id, cell_id,
              grid_version, occurred_at, status, operator_id, network_type,
              transport, vpn, environment, download_mbps, upload_mbps, rtt_ms
         FROM observations
        WHERE occurred_at > $1 AND occurred_at <= $2`,
      [periodFromIso, nowIso],
    );
    const byCell = new Map<string, EvaluationObservation[]>();
    for (const row of dbRows.rows) {
      const observation = rowToObservation(row);
      if (!observation || observation.gridVersion !== DEMO_GRID.gridVersion) {
        continue;
      }
      const bucket = byCell.get(observation.cellId);
      if (bucket) {
        bucket.push(observation);
      } else {
        byCell.set(observation.cellId, [observation]);
      }
    }

    // Окно фиксированной базовой сетки, попадающее в bbox.
    const grid = DEMO_GRID;
    const top = cellIndexAt({ longitude: west, latitude: north }, grid);
    const bottom = cellIndexAt({ longitude: east, latitude: south }, grid);

    const features = [];
    for (let column = top.column; column <= bottom.column; column += 1) {
      for (let row = bottom.row; row <= top.row; row += 1) {
        const cellId = formatCellId({ gridVersion: grid.gridVersion, column, row });
        const summary = evaluateCell({
          cellId,
          gridVersion: grid.gridVersion,
          observations: byCell.get(cellId) ?? [],
          filters,
          now: nowIso,
        });
        features.push({
          type: 'Feature' as const,
          id: cellId,
          geometry: { type: 'Polygon' as const, coordinates: [cellPolygon(cellId, grid).ring] },
          properties: {
            cellId,
            gridVersion: grid.gridVersion,
            status: summary.status satisfies CellStatus,
            sampleCount: summary.sampleCount,
          },
        });
      }
    }

    res.json({
      type: 'FeatureCollection',
      methodologyVersion: DEFAULT_METHODOLOGY.methodologyVersion,
      calculatedAt: nowIso,
      features,
    });
  }
}
