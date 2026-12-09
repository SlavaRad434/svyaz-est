/**
 * Точка доступа к данным приложения (ADR-001).
 * demo — единственный экземпляр демо-шлюза на приложение (данные не
 * покидают браузер); http — HttpGateway к apps/api с тем же контрактом.
 * Переключение — VITE_API_MODE (см. lib/api.ts).
 */
import type { DataGateway } from '@svyaz-est/contracts';
import { api } from '@/shared/api/api';
import { HttpGateway } from '@/shared/api/http-gateway';
import { DemoGateway } from '@/shared/api/demo-gateway';
import type { DemoRole } from '@/shared/api/demo-store';

export const demoGateway = new DemoGateway();
export const demoStore = demoGateway.store;

/** Активный шлюз: демо-адаптер или HTTP-клиент к apps/api. */
export const gateway: DataGateway = api.mode === 'http' ? new HttpGateway() : demoGateway;

export { api } from '@/shared/api/api';
export type { DemoRole };
