import type { DataGateway } from '@svyaz-est/contracts';
import { api } from '@/shared/api/api';
import { HttpGateway } from '@/shared/api/http-gateway';
import { DemoGateway } from '@/shared/api/demo-gateway';
import type { DemoRole } from '@/shared/api/demo-store';

export const demoGateway = new DemoGateway();
export const demoStore = demoGateway.store;

export const gateway: DataGateway = api.mode === 'http' ? new HttpGateway() : demoGateway;

export { api } from '@/shared/api/api';
export type { DemoRole };
