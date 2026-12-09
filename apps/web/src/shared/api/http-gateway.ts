/**
 * HTTP-реализация контракта DataGateway (ADR-001): все вызовы уходят
 * на apps/api, данные — из PostgreSQL, оценка зон — evaluateCell на
 * сервере. Структуры ответов сервера совпадают с контрактами.
 */
import type {
  Bbox,
  CatalogResponse,
  CellFilters,
  CellSummary,
  CreateTestSessionInput,
  FailureEventInput,
  GridConfig,
  MapCellsResponse,
  MeasurementInput,
  ModerationAction,
  ObservationReceipt,
  OwnObservation,
  TestSession,
  UUID,
  DataGateway,
  AdminObservation,
  ModerationActionEntry,
  ModerationResult,
} from '@svyaz-est/contracts';
import { api } from '@/shared/api/api';
import { appState } from '@/shared/app-state/appState';

export class HttpGateway implements DataGateway {
  /** Токены попыток по attemptId (выдаются сервером в /test-sessions). */
  private readonly attemptTokens = new Map<UUID, string>();

  async getGrid(): Promise<GridConfig> {
    return api.get<GridConfig>('/grid');
  }

  async getCatalog(): Promise<CatalogResponse> {
    return api.get<CatalogResponse>('/catalog');
  }

  async getMapCells(filters: CellFilters, bbox?: Bbox): Promise<MapCellsResponse> {
    const params = new URLSearchParams({
      operatorId: filters.operatorId,
      networkType: filters.networkType,
      environment: filters.environment,
      profileCode: filters.profileCode,
      days: String(Math.round(
        (Date.parse(filters.periodTo) - Date.parse(filters.periodFrom)) / 86_400_000,
      )),
    });
    if (bbox) {
      params.set('west', String(bbox[0]));
      params.set('south', String(bbox[1]));
      params.set('east', String(bbox[2]));
      params.set('north', String(bbox[3]));
    }
    return api.get<MapCellsResponse>(`/map/cells?${params.toString()}`);
  }

  async getCellSummary(
    cellId: string,
    filters: CellFilters,
    _bbox?: Bbox,
  ): Promise<CellSummary> {
    const params = new URLSearchParams({
      operatorId: filters.operatorId,
      networkType: filters.networkType,
      environment: filters.environment,
      profileCode: filters.profileCode,
      days: String(Math.round(
        (Date.parse(filters.periodTo) - Date.parse(filters.periodFrom)) / 86_400_000,
      )),
    });
    return api.get<CellSummary>(`/cells/${encodeURIComponent(cellId)}/summary?${params.toString()}`);
  }

  async createTestSession(
    input: CreateTestSessionInput,
    _token: string,
    _idempotencyKey: UUID,
  ): Promise<TestSession> {
    const response = await api.post<
      TestSession & { attemptToken: string }
    >('/test-sessions', {
      attemptId: input.attemptId,
      trafficLimitBytes: input.trafficLimitBytes,
    });
    this.attemptTokens.set(input.attemptId, response.attemptToken);
    // Поля attemptToken не входит в контракт TestSession — снимаем.
    const { attemptToken: _drop, ...session } = response;
    void _drop;
    return session;
  }

  async submitObservation(
    input: MeasurementInput | FailureEventInput,
    _token: string,
    _idempotencyKey: UUID,
  ): Promise<ObservationReceipt> {
    const attemptToken = this.attemptTokens.get(input.attemptId) ?? '';
    const res = await fetch(`${api.url}/observations`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Attempt-Token': attemptToken,
      },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      throw new Error(`API ${res.status}: ${res.statusText}`);
    }
    const receipt = (await res.json()) as ObservationReceipt;
    appState.bump();
    return receipt;
  }

  async getAdminObservations(): Promise<AdminObservation[]> {
    const data = await api.get<{ observations: AdminObservation[] }>('/admin/observations');
    return data.observations;
  }

  async moderateObservation(
    observationId: UUID,
    action: ModerationAction,
    reasonCode: string,
  ): Promise<ModerationResult> {
    const result = await api.post<ModerationResult & { cellId?: string }>(
      `/admin/observations/${observationId}/${action}`,
      { reasonCode },
    );
    appState.bump();
    return { id: result.id, status: result.status, recalculation: 'pending' };
  }

  async getModerationJournal(): Promise<ModerationActionEntry[]> {
    const data = await api.get<{ entries: ModerationActionEntry[] }>('/admin/journal');
    return data.entries;
  }

  async getMyObservations(): Promise<OwnObservation[]> {
    const data = await api.get<{ observations: OwnObservation[] }>('/me/observations');
    return data.observations;
  }

  async deleteObservation(observationId: UUID): Promise<void> {
    await api.post(`/me/observations/${observationId}/delete`);
    appState.bump();
  }

  async deleteAccount(): Promise<{ requestId: UUID; status: 'accepted' }> {
    return api.post<{ requestId: UUID; status: 'accepted' }>('/me/account/delete');
  }

  // Сигнатура контракта требует signal — игнорируем в этой реализации.
  voidSignal(_signal?: AbortSignal): void {
    void _signal;
  }
}
