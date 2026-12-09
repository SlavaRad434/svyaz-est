import type { ProfileCode } from '@svyaz-est/contracts';

export interface TaskProfileThresholds {
  name: string;
  minDownloadMbps: number;
  minUploadMbps: number;
  maxRttMs: number;
}

export interface MethodologyConfig {
  methodologyVersion: string;
    windowDays: number;
    halfLifeDays: number;
    minSamples: number;
    minDates: number;
    greenShare: number;
    yellowShare: number;
    trustUnknownVpn: boolean;
    pilotUtcOffsetMinutes: number;
  profiles: Record<ProfileCode, TaskProfileThresholds>;
}

export const METHODOLOGY_VERSION = '2-guest-draft';

export const DEFAULT_METHODOLOGY: MethodologyConfig = {
  methodologyVersion: METHODOLOGY_VERSION,
  windowDays: 30,
  halfLifeDays: 14,
  minSamples: 5,
  minDates: 2,
  greenShare: 0.8,
  yellowShare: 0.5,
  trustUnknownVpn: false,

  pilotUtcOffsetMinutes: 240,
  profiles: {
    basic: {
      name: 'Базовые задачи',
      minDownloadMbps: 1,
      minUploadMbps: 0.5,
      maxRttMs: 300,
    },
    'video-call': {
      name: 'Видеозвонок',
      minDownloadMbps: 5,
      minUploadMbps: 3,
      maxRttMs: 150,
    },
  },
};

export const REASON_CODES = {
  INSUFFICIENT_SAMPLES: 'INSUFFICIENT_SAMPLES',
  INSUFFICIENT_DATES: 'INSUFFICIENT_DATES',
  EXCLUDED_TRANSPORT: 'EXCLUDED_TRANSPORT',
  UNKNOWN_OPERATOR: 'UNKNOWN_OPERATOR',
  VPN_DETECTED: 'VPN_DETECTED',
  UNVERIFIED_METADATA: 'UNVERIFIED_METADATA',
  OLD_RECORD: 'OLD_RECORD',
  PROFILE_PASSED: 'PROFILE_PASSED',
  PROFILE_PARTIALLY_PASSED: 'PROFILE_PARTIALLY_PASSED',
  PROFILE_FAILED: 'PROFILE_FAILED',
  GUEST_AUTHOR_INDEPENDENCE_UNVERIFIED: 'GUEST_AUTHOR_INDEPENDENCE_UNVERIFIED',
} as const;

export type ReasonCode = (typeof REASON_CODES)[keyof typeof REASON_CODES];
