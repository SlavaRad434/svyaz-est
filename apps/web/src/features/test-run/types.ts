import type { FailureEventInput, MeasurementInput } from '@svyaz-est/contracts';

export type DemoTestOutcomePreset =
  | 'success'
  | 'failure'
  | 'location-denied'
  | 'mixed'
  | 'unknown-metadata';

export interface DemoTestRequest {
  outcome?: DemoTestOutcomePreset;
    cellId: string;
  gridVersion: string;
  signal: AbortSignal;
  onStage: (stage: DemoTestStage) => void;
  onContext?: (context: DemoTestContext) => void;
}

export interface DemoTestContext {
  cellId: string | null;
  networkType: string;
  transport: string;
  operatorKnown: boolean;
}

export type DemoTestStage =
  | { phase: 'preparation'; label: string; progress: number }
  | { phase: 'probe'; label: string; progress: number; rttMs: number | null }
  | { phase: 'download'; label: string; progress: number; mbps?: number }
  | { phase: 'upload'; label: string; progress: number; mbps?: number }
  | { phase: 'finishing'; label: string; progress: number };

export type DemoTestResult =
  | { kind: 'publishable'; input: MeasurementInput }
  | { kind: 'failure'; input: FailureEventInput }
  | {
      kind: 'local-only';
      reason: 'LOCATION_UNAVAILABLE';
      metrics: { downloadMbps: number; uploadMbps: number; rttMs: number };
    }
  | { kind: 'cancelled' };

