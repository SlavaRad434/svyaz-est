export type UUID = string;
export type Instant = string;

export type NetworkType = '2g' | '3g' | '4g' | '5g' | 'unknown';
export type Transport = 'cellular' | 'wifi' | 'other' | 'unknown';
export type Environment = 'indoor' | 'outdoor' | 'unknown';
export type VpnStatus = 'detected' | 'not-detected' | 'unknown';
export type ProfileCode = 'basic' | 'video-call';
export type CellStatus = 'green' | 'yellow' | 'red' | 'insufficient_data';

export type MetadataField =
  | 'operatorId'
  | 'networkType'
  | 'transport'
  | 'vpn'
  | 'environment';

export type MetadataProvenanceCode = string;

export type Actor = { kind: 'guest' } | { kind: 'member'; userId: UUID };

export interface CreateTestSessionInput {
  attemptId: UUID;
    trafficLimitBytes: number;
}

export interface TestSession {
  id: UUID;
  attemptId: UUID;
    authorKind: 'guest' | 'member';
  methodVersion: string;
  serverId: string;
    expiresAt: Instant;
    acceptUntil: Instant;
  trafficLimitBytes: number;
    durationLimitMs: number;
}

export interface Metadata {
  operatorId: string | null;
  networkType: NetworkType;
  transport: Transport;
  vpn: VpnStatus;
  environment: Environment;
  metadataProvenance: Record<MetadataField, MetadataProvenanceCode>;
}

export interface MeasurementInput extends Metadata {
  attemptId: UUID;
  testSessionId: UUID;
  gridVersion: string;
  cellId: string;
  occurredAt: Instant;
  downloadMbps: number;
  uploadMbps: number;
  rttMs: number;
  source: 'builtin-speed-test';
  inputMethod: 'automatic';
  methodVersion: string;
}

export interface FailureEventInput extends Metadata {
  attemptId: UUID;
  testSessionId: UUID | null;
  gridVersion: string | null;
  cellId: string | null;
  occurredAt: Instant;
  stage: 'session' | 'probe' | 'download' | 'upload';
  errorCode: 'NETWORK_ERROR' | 'TIMEOUT' | 'SERVER_ERROR';
  source: 'builtin-speed-test';
  methodVersion: string;
}

export interface ObservationReceipt {
  id: UUID;
  attemptId: UUID;
  kind: 'measurement' | 'failure-event';
    status: 'accepted';
  submittedAt: Instant;
}

export interface CellFilters {
  operatorId: string | 'unknown';
  networkType: NetworkType;
  environment: Environment;
  periodFrom: Instant;
  periodTo: Instant;
  profileCode: ProfileCode;
}

export interface CellSummaryMetrics {
  downloadMbps: number | null;
  uploadMbps: number | null;
  rttMs: number | null;
}

export interface CellSummary {
  cellId: string;
  gridVersion: string;
  filters: CellFilters;
  methodologyVersion: string;
  calculatedAt: Instant;
  status: CellStatus;
  reasonCodes: string[];
    sampleCount: number;
    lastMeasurementDate: string | null;
  metrics: CellSummaryMetrics;
    complaintCount: number;
}

export type Bbox = [number, number, number, number];

export interface GridConfig {
  gridVersion: string;
  cellSizeMeters: number;
  crs: string;
  projectionDefinition: string;
  originEasting: number;
  originNorthing: number;
  pilotBoundary: Bbox;
  timezone: string;
    projectionParams?: LocalEquirectangularParams;
}

export interface LocalEquirectangularParams {
  type: 'local-equirectangular';
  centerLongitude: number;
  centerLatitude: number;
}

export interface GeoPoint {
  longitude: number;
  latitude: number;
}

export interface CellFeatureProperties {
  cellId: string;
  gridVersion: string;
  status: CellStatus;
  sampleCount: number;
}

export interface CellMapFeature {
  type: 'Feature';
    id: string;
  geometry: { type: 'Polygon'; coordinates: [number, number][][] };
  properties: CellFeatureProperties;
}

export interface MapCellsResponse {
  type: 'FeatureCollection';
  methodologyVersion: string;
  calculatedAt: Instant;
  features: CellMapFeature[];
}

export interface OperatorRef {
  id: string;
  name: string;
}

export interface ProfileRef {
  code: ProfileCode;
  name: string;
  minDownloadMbps: number;
  minUploadMbps: number;
  maxRttMs: number;
}

export interface ModerationReason {
  code: string;
  label: string;
}

export interface CatalogResponse {
  operators: OperatorRef[];
  profiles: ProfileRef[];
    moderationReasons: ModerationReason[];
  methodologyVersion: string;
  gridVersion: string;
}

export interface AdminObservation {
  id: UUID;
  cellId: string;
  kind: 'measurement' | 'failure-event';
  status: 'active' | 'hidden';
  occurredAt: Instant;
  authorKind: 'guest' | 'member';
  downloadMbps: number | null;
  uploadMbps: number | null;
  rttMs: number | null;
  errorCode: string | null;
  ispName: string | null;
}

export interface ModerationActionEntry {
  id: UUID;
  observationId: UUID;
  moderatorId: UUID;
  action: 'hide' | 'restore';
  reasonCode: string;
  reasonLabel: string;
  createdAt: Instant;
}

export interface OwnObservation {
  id: UUID;
  cellId: string;
  kind: 'measurement' | 'failure-event';
  status: 'active' | 'hidden';
  occurredAt: Instant;
  downloadMbps: number | null;
  uploadMbps: number | null;
  rttMs: number | null;
  ispName: string | null;
}

export interface DeletionEventEntry {
  id: UUID;
  targetType: 'observation' | 'account';
  targetId: UUID;
  requestedAt: Instant;
}
