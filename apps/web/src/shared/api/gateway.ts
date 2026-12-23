import type { DataGateway } from '@svyaz-est/contracts';
import { HttpGateway } from '@/shared/api/HttpGateway';

export const gateway: DataGateway = new HttpGateway();

export { api } from '@/shared/api/api';
