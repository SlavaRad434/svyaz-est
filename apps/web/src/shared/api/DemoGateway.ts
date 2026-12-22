import {
  cellCenter,
  cellIndexAt,
  cellPolygon,
  DEFAULT_METHODOLOGY,
  DEMO_GRID,
  evaluateCell,
  formatCellId,
  lonSpanMeters,
  parseCellId,
  withCellSize,
  type EvaluationObservation,
} from '@svyaz-est/domain';
import {
  failureEventInputSchema,
  measurementInputSchema,
  type AdminObservation,
  type Bbox,
  type CatalogResponse,
  type CellFilters,
  type CellSummary,
  type CreateTestSessionInput,
  type DataGateway,
  type FailureEventInput,
  type GridConfig,
  type MapCellsResponse,
  type MeasurementInput,
  type ModerationAction,
  type ModerationActionEntry,
  type ModerationResult,
  type ObservationReceipt,
  type OwnObservation,
  type TestSession,
  type UUID,
} from '@svyaz-est/contracts';
import { buildDemoCatalog, moderationReasonLabel } from '@svyaz-est/domain';
import { buildDemoObservations } from '@svyaz-est/domain';
import { DemoStore } from './DemoStore';

export const DEMO_TRAFFIC_LIMIT_BYTES = 10 * 1024 * 1024;
export const DEMO_DURATION_LIMIT_MS = 30_000;
export const DEMO_METHOD_VERSION = '1';

const TARGET_COLUMNS = 10;

const EDGE_STEP_METERS = 10;

const MIN_EDGE_METERS = 100;

interface DemoTestSession {
  session: TestSession;
  authorId: string | null;
  token: string;
}

export class DemoGateway implements DataGateway {
  readonly store: DemoStore;
  private readonly sessions = new Map<UUID, DemoTestSession>();
  private readonly sessionByKey = new Map<string, DemoTestSession>();
  private readonly receipts = new Map<string, ObservationReceipt>();
    failNextSubmit = false;
    private groupCache: {
    edgeMeters: number;
    storeVersion: number;
    byCell: Map<string, EvaluationObservation[]>;
  } | null = null;

  private readonly nowAt: string;

  constructor(now: Date = new Date()) {
    this.nowAt = now.toISOString();
    this.store = new DemoStore();
    this.store.addAll(buildDemoObservations(now));
  }

  async getGrid(): Promise<GridConfig> {
    return DEMO_GRID;
  }

  async getCatalog(): Promise<CatalogResponse> {
    return buildDemoCatalog(DEMO_GRID.gridVersion);
  }

  async getMapCells(filters: CellFilters, bbox?: Bbox): Promise<MapCellsResponse> {
    const now = this.nowAt;
    const { grid, cellIds } = this.viewportWindow(bbox);
    const byCell = this.groupByGrid(grid);

    const features = cellIds.map((cellId) => {
      const summary = evaluateCell({
        cellId,
        gridVersion: grid.gridVersion,
        observations: byCell.get(cellId) ?? [],
        filters,
        now,
      });
      return {
        type: 'Feature' as const,
        id: `${cellId}|${filters.operatorId}|${filters.networkType}|${filters.environment}|${filters.profileCode}`,
        geometry: {
          type: 'Polygon' as const,
          coordinates: [cellPolygon(cellId, grid).ring],
        },
        properties: {
          cellId,
          gridVersion: grid.gridVersion,
          status: summary.status,
          sampleCount: summary.sampleCount,
        },
      };
    });

    return {
      type: 'FeatureCollection',
      methodologyVersion: DEFAULT_METHODOLOGY.methodologyVersion,
      calculatedAt: now,
      features,
    };
  }

  async getCellSummary(
    cellId: string,
    filters: CellFilters,
    bbox?: Bbox,
  ): Promise<CellSummary> {
    const { grid } = this.viewportWindow(bbox);
    const byCell = this.groupByGrid(grid);
    return evaluateCell({
      cellId,
      gridVersion: grid.gridVersion,
      observations: byCell.get(cellId) ?? [],
      filters,
      now: this.nowAt,
    });
  }

    async getAdminObservations(): Promise<AdminObservation[]> {
    return this.store.list().map((observation) => ({
      id: observation.id,
      cellId: observation.cellId,
      kind: observation.kind,
      status: observation.status,
      occurredAt: observation.occurredAt,
      authorKind: observation.authorId === null ? 'guest' : 'member',
      ispName: null,
      downloadMbps: observation.metrics?.downloadMbps ?? null,
      uploadMbps: observation.metrics?.uploadMbps ?? null,
      rttMs: observation.metrics?.rttMs ?? null,
      errorCode: null,
    }));
  }

    async moderateObservation(
    observationId: UUID,
    action: ModerationAction,
    reasonCode: string,
  ): Promise<ModerationResult> {
    if (this.store.role !== 'admin') {
      throw new Error('DEMO_FORBIDDEN: модерация доступна только администратору');
    }
    const reasonLabel = moderationReasonLabel(reasonCode);
    const applied = this.store.moderate(observationId, action, reasonCode, reasonLabel);
    if (!applied) {
      throw new Error('DEMO_NOT_FOUND: запись не найдена');
    }
    return {
      id: observationId,
      status: action === 'hide' ? 'hidden' : 'active',
      recalculation: 'pending',
    };
  }

    async getModerationJournal(): Promise<ModerationActionEntry[]> {
    return [...this.store.listModerationActions()];
  }

    async getMyObservations(): Promise<OwnObservation[]> {
    const authorId = this.store.currentAuthorId;
    if (authorId === null) {
      return [];
    }
    return this.store
      .list()
      .filter((observation) => observation.authorId === authorId)
      .map((observation) => ({
        id: observation.id,
        ispName: null,
        cellId: observation.cellId,
        kind: observation.kind,
        status: observation.status,
        occurredAt: observation.occurredAt,
        downloadMbps: observation.metrics?.downloadMbps ?? null,
        uploadMbps: observation.metrics?.uploadMbps ?? null,
        rttMs: observation.metrics?.rttMs ?? null,
      }));
  }

    async deleteObservation(observationId: UUID): Promise<void> {
    const requesterId = this.store.currentAuthorId;
    if (requesterId === null) {
      throw new Error('DEMO_FORBIDDEN: гость не может удалять записи, требуется вход');
    }
    const applied = this.store.removeObservation(observationId, requesterId);
    if (!applied) {
      throw new Error('DEMO_FORBIDDEN: запись не найдена или принадлежит другому аккаунту');
    }
  }

    async deleteAccount(): Promise<{ requestId: UUID; status: 'accepted' }> {
    const accountId = this.store.currentAuthorId;
    if (accountId === null) {
      throw new Error('DEMO_FORBIDDEN: гость не имеет аккаунта');
    }
    this.store.deleteAccount(accountId);
    return { requestId: crypto.randomUUID(), status: 'accepted' };
  }

  async createTestSession(
    input: CreateTestSessionInput,
    token: string,
    idempotencyKey: UUID,
  ): Promise<TestSession> {


    const existingSession = this.sessionByKey.get(idempotencyKey);
    if (existingSession) {
      return existingSession.session;
    }
    const now = Date.now();
    const session: TestSession = {
      id: crypto.randomUUID(),
      attemptId: input.attemptId,
      authorKind: this.store.currentAuthorId === null ? 'guest' : 'member',
      methodVersion: DEMO_METHOD_VERSION,
      serverId: 'demo-server-1',
      expiresAt: new Date(now + DEMO_DURATION_LIMIT_MS).toISOString(),
      acceptUntil: new Date(now + 5 * 60_000).toISOString(),
      trafficLimitBytes: Math.min(input.trafficLimitBytes, DEMO_TRAFFIC_LIMIT_BYTES),
      durationLimitMs: DEMO_DURATION_LIMIT_MS,
    };
    this.sessions.set(session.id, {
      session,
      authorId: this.store.currentAuthorId,
      token,
    });
    this.sessionByKey.set(idempotencyKey, this.sessions.get(session.id)!);
    return session;
  }

  async submitObservation(
    input: MeasurementInput | FailureEventInput,
    token: string,
    idempotencyKey: UUID,
  ): Promise<ObservationReceipt> {
    if (this.failNextSubmit) {
      this.failNextSubmit = false;
      throw new Error('DEMO_NETWORK_DOWN: соединение потеряно, запись осталась в локальной очереди');
    }
    const existing = this.receipts.get(idempotencyKey);
    if (existing) {
      return existing;
    }
    const isFailure = 'stage' in input;
    const parsed = isFailure
      ? failureEventInputSchema.safeParse(input)
      : measurementInputSchema.safeParse(input);
    if (!parsed.success) {
      throw new Error(
        `DEMO_VALIDATION_ERROR: ${parsed.error.issues[0]?.message ?? 'невалидная запись'}`,
      );
    }

    const testSessionId = input.testSessionId;
    const demoSession = testSessionId ? this.sessions.get(testSessionId) : undefined;
    if (testSessionId) {
      if (!demoSession || demoSession.session.attemptId !== input.attemptId || demoSession.token !== token) {
        throw new Error('DEMO_INVALID_TEST_TOKEN');
      }
    }

    const observation: EvaluationObservation = {
      id: crypto.randomUUID(),
      kind: isFailure ? 'failure-event' : 'measurement',
      attemptId: input.attemptId,
      testSessionId: input.testSessionId,

      authorId: demoSession ? demoSession.authorId : null,

      cellId: input.cellId ?? '__no_cell__',
      occurredAt: input.occurredAt,
      status: 'active',
      operatorId: input.operatorId,
      networkType: input.networkType,
      transport: input.transport,
      vpn: input.vpn,
      environment: input.environment,
      ...('downloadMbps' in input
        ? { metrics: { downloadMbps: input.downloadMbps, uploadMbps: input.uploadMbps, rttMs: input.rttMs } }
        : {}),
    };
    this.store.add(observation);

    const receipt: ObservationReceipt = {
      id: crypto.randomUUID(),
      attemptId: input.attemptId,
      kind: observation.kind,
      status: 'accepted',
      submittedAt: new Date().toISOString(),
    };
    this.receipts.set(idempotencyKey, receipt);
    return receipt;
  }

    private viewportWindow(bbox?: Bbox): { grid: GridConfig; cellIds: string[] } {
    const [west, south, east, north] = bbox ?? DEMO_GRID.pilotBoundary;
    const widthMeters = lonSpanMeters(east - west, DEMO_GRID);
    const rawEdge = widthMeters / TARGET_COLUMNS;
    const edge = Math.max(MIN_EDGE_METERS, Math.round(rawEdge / EDGE_STEP_METERS) * EDGE_STEP_METERS);
    const grid = withCellSize(DEMO_GRID, edge);


    const top = cellIndexAt({ longitude: west, latitude: north }, grid);
    const bottom = cellIndexAt({ longitude: east, latitude: south }, grid);
    const cellIds: string[] = [];
    for (let column = top.column; column <= bottom.column; column += 1) {
      for (let row = bottom.row; row <= top.row; row += 1) {
        cellIds.push(formatCellId({ gridVersion: grid.gridVersion, column, row }));
      }
    }
    return { grid, cellIds };
  }

    private groupByGrid(grid: GridConfig): Map<string, EvaluationObservation[]> {
    const storeVersion = this.store.snapshotVersion;
    const cached = this.groupCache;
    if (cached && cached.edgeMeters === grid.cellSizeMeters && cached.storeVersion === storeVersion) {
      return cached.byCell;
    }
    const byCell = this.buildGroups(grid);
    this.groupCache = { edgeMeters: grid.cellSizeMeters, storeVersion, byCell };
    return byCell;
  }

  private buildGroups(grid: GridConfig): Map<string, EvaluationObservation[]> {
    const byCell = new Map<string, EvaluationObservation[]>();
    for (const observation of this.store.list()) {
      let ref: { gridVersion: string; column: number; row: number };
      try {
        ref = parseCellId(observation.cellId);
      } catch {
        continue;
      }
      if (ref.gridVersion !== DEMO_GRID.gridVersion) {
        continue;
      }
      const point = cellCenter(observation.cellId, DEMO_GRID);
      const index = cellIndexAt(point, grid);
      const cellId = formatCellId({ gridVersion: grid.gridVersion, ...index });


      const remapped: EvaluationObservation = { ...observation, cellId };
      const bucket = byCell.get(cellId);
      if (bucket) {
        bucket.push(remapped);
      } else {
        byCell.set(cellId, [remapped]);
      }
    }
    return byCell;
  }
}
