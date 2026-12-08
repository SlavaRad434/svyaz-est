/**
 * Точка доступа к данным приложения (ADR-001).
 * demo — единственный экземпляр демо-шлюза на приложение (данные не
 * покидают браузер); http — HttpGateway к apps/api с тем же контрактом.
 * Переключение — VITE_API_MODE (см. lib/api.ts).
 */
import type { DataGateway } from '@svyaz-est/contracts';
import { api } from './api';
import { HttpGateway } from './httpGateway';
import { DemoGateway } from '../demo/gateway';
import type { DemoRole } from '../demo/DemoStore';

export const demoGateway = new DemoGateway();
export const demoStore = demoGateway.store;

/** Активный шлюз: демо-адаптер или HTTP-клиент к apps/api. */
export const gateway: DataGateway = api.mode === 'http' ? new HttpGateway() : demoGateway;

export { api } from './api';
export type { DemoRole };
