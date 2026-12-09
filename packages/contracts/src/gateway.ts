import type {
  AdminObservation,
  Bbox,
  CatalogResponse,
  CellFilters,
  CellSummary,
  CreateTestSessionInput,
  FailureEventInput,
  GridConfig,
  MapCellsResponse,
  MeasurementInput,
  ModerationActionEntry,
  ObservationReceipt,
  OwnObservation,
  TestSession,
  UUID,
} from './types';

export type ModerationAction = 'hide' | 'restore';

export interface ModerationResult {
  id: UUID;
  status: 'active' | 'hidden';
  recalculation: 'pending';
}

export interface DataGateway {
  getGrid(signal?: AbortSignal): Promise<GridConfig>;
  getCatalog(signal?: AbortSignal): Promise<CatalogResponse>;
  getMapCells(
    filters: CellFilters,
    bbox?: Bbox,
    signal?: AbortSignal,
  ): Promise<MapCellsResponse>;
  getCellSummary(
    cellId: string,
    filters: CellFilters,
    bbox?: Bbox,
    signal?: AbortSignal,
  ): Promise<CellSummary>;
  createTestSession(
    input: CreateTestSessionInput,
    token: string,
    idempotencyKey: UUID,
  ): Promise<TestSession>;
  submitObservation(
    input: MeasurementInput | FailureEventInput,
    token: string,
    idempotencyKey: UUID,
  ): Promise<ObservationReceipt>;
    getAdminObservations(signal?: AbortSignal): Promise<AdminObservation[]>;
    moderateObservation(
    observationId: UUID,
    action: ModerationAction,
    reasonCode: string,
    signal?: AbortSignal,
  ): Promise<ModerationResult>;
    getModerationJournal(signal?: AbortSignal): Promise<ModerationActionEntry[]>;
    getMyObservations(signal?: AbortSignal): Promise<OwnObservation[]>;
    deleteObservation(observationId: UUID, signal?: AbortSignal): Promise<void>;
    deleteAccount(signal?: AbortSignal): Promise<{ requestId: UUID; status: 'accepted' }>;
}
