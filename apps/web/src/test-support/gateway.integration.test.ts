import { describe, expect, it } from 'vitest';
import type { MeasurementInput, UUID } from '@svyaz-est/contracts';
import { InMemoryGateway } from '../test-support/InMemoryGateway';
import type { EvaluationObservation } from '@svyaz-est/domain';
import { DEMO_MEMBER_ID } from '../test-support/InMemoryStore';
import { InMemoryAdapter, PendingQueue } from '@/features/test-run/queue';

const NOW = '2026-11-15T12:00:00.000Z';

const FILTERS = {
  operatorId: 'operator-mts',
  networkType: '4g' as const,
  environment: 'outdoor' as const,
  profileCode: 'basic' as const,
  periodFrom: '2026-01-01T00:00:00Z',
  periodTo: '2027-01-01T00:00:00Z',
};

function buildMeasurement(attemptId: UUID, testSessionId: UUID, cellId: string): MeasurementInput {
  return {
    operatorId: 'operator-mts',
    networkType: '4g',
    transport: 'cellular',
    vpn: 'not-detected',
    environment: 'outdoor',
    metadataProvenance: {
      operatorId: 'demo',
      networkType: 'demo',
      transport: 'demo',
      vpn: 'demo',
      environment: 'demo',
    },
    attemptId,
    testSessionId,
    gridVersion: 'demo-izh-v1',
    cellId,
    occurredAt: NOW,
    downloadMbps: 25,
    uploadMbps: 10,
    rttMs: 50,
    source: 'builtin-speed-test',
    inputMethod: 'automatic',
    methodVersion: '1',
  };
}

describe('InMemoryGateway — интеграция', () => {
  it('повтор отправки с тем же ключом не создаёт дубль (NFR-07)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    const attemptId = crypto.randomUUID();
    const session = await gateway.createTestSession(
      { attemptId, trafficLimitBytes: 1024 },
      'token',
      'key-1',
    );
    const input = buildMeasurement(attemptId, session.id, 'demo-izh-v1:15:15');

    const first = await gateway.submitObservation(input, 'token', 'key-1');
    const second = await gateway.submitObservation(input, 'token', 'key-1');

    expect(second).toEqual(first);
    const byAttempt = gateway.store.list().filter((o: EvaluationObservation) => o.attemptId === attemptId);
    expect(byAttempt).toHaveLength(1);
  });

  it('авторство гостя зафиксировано при создании сессии и не меняется после входа (US-05)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));

    const attemptId = crypto.randomUUID();
    const session = await gateway.createTestSession(
      { attemptId, trafficLimitBytes: 1024 },
      'token',
      'key-guest',
    );
    expect(session.authorKind).toBe('guest');

    gateway.store.setRole('member');

    await gateway.submitObservation(buildMeasurement(attemptId, session.id, 'demo-izh-v1:15:15'), 'token', 'key-guest');

    const observation = gateway.store.list().find((o: EvaluationObservation) => o.attemptId === attemptId);
    expect(observation).toBeDefined();
    expect(observation!.authorId).toBeNull();
  });

  it('скрытие записи модератором уменьшает выборку ячейки (US-08, NFR-08)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    const cellId = 'demo-izh-v1:15:15';
    for (let i = 0; i < 2; i += 1) {
      const attemptId = crypto.randomUUID();
      const session = await gateway.createTestSession(
        { attemptId, trafficLimitBytes: 1024 },
        `token-${i}`,
        `key-${i}`,
      );
      await gateway.submitObservation(buildMeasurement(attemptId, session.id, cellId), `token-${i}`, `key-${i}`);
    }


    const metersPerDegLon = 60854;
    const metersPerDegLat = 111194.9;
    const lon0 = 53.2115;
    const lat0 = 56.8519;
    const bbox = [
      lon0 + 3000 / metersPerDegLon,
      lat0 + 3000 / metersPerDegLat,
      lon0 + 5500 / metersPerDegLon,
      lat0 + 5500 / metersPerDegLat,
    ] as [number, number, number, number];

    const before = await gateway.getCellSummary(cellId, FILTERS, bbox);
    expect(before.sampleCount).toBe(2);


    const target = gateway.store.list().find((o: EvaluationObservation) => o.cellId === cellId && o.status === 'active');
    expect(target).toBeDefined();
    expect(gateway.store.setStatus(target!.id, 'hidden')).toBe(true);

    const after = await gateway.getCellSummary(cellId, FILTERS, bbox);
    expect(after.sampleCount).toBe(1);
  });

  it('очередь: разрыв сети сохраняет запись, повторная доставка не создаёт дубль (US-12)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    const queue = new PendingQueue(new InMemoryAdapter());
    const attemptId = crypto.randomUUID();
    const session = await gateway.createTestSession(
      { attemptId, trafficLimitBytes: 1024 },
      'attempt-token',
      'idem-key',
    );
    const input = buildMeasurement(attemptId, session.id, 'demo-izh-v1:15:15');


    gateway.failNextSubmit = true;
    queue.enqueue({ input, attemptToken: 'attempt-token', idempotencyKey: 'idem-key', enqueuedAt: NOW });
    const deliveredOnFailure = await queue.deliverAll(async (value, token, key) => {
      await gateway.submitObservation(value as MeasurementInput, token, key);
    });
    expect(deliveredOnFailure).toBe(0);
    expect(queue.list()).toHaveLength(1);
    expect(queue.list()[0]!.attempts).toBe(1);


    gateway.failNextSubmit = false;
    const deliveredOnRetry = await queue.deliverAll(async (value, token, key) => {
      await gateway.submitObservation(value as MeasurementInput, token, key);
    });
    expect(deliveredOnRetry).toBe(1);
    expect(queue.list()).toHaveLength(0);

    const byAttempt = gateway.store.list().filter((o: EvaluationObservation) => o.attemptId === attemptId);
    expect(byAttempt).toHaveLength(1);
  });

  it('модерация недоступна без роли администратора (NFR-04)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    gateway.store.setRole('guest');
    const row = (await gateway.getAdminObservations())[0]!;
    await expect(gateway.moderateObservation(row.id, 'hide', 'DATA_ERROR')).rejects.toThrow(
      'DEMO_FORBIDDEN',
    );

    gateway.store.setRole('member');
    await expect(gateway.moderateObservation(row.id, 'hide', 'DATA_ERROR')).rejects.toThrow(
      'DEMO_FORBIDDEN',
    );
    expect(await gateway.getModerationJournal()).toHaveLength(0);
  });

  it('модерация: скрытие с причиной попадает в журнал, восстановление возвращает запись (US-09)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    gateway.store.setRole('admin');
    const attemptId = crypto.randomUUID();
    const session = await gateway.createTestSession(
      { attemptId, trafficLimitBytes: 1024 },
      'token',
      'key',
    );
    const cellId = 'demo-izh-v1:15:15';
    await gateway.submitObservation(buildMeasurement(attemptId, session.id, cellId), 'token', 'key');

    const result = await gateway.moderateObservation(
      gateway.store.list().find((o: EvaluationObservation) => o.cellId === cellId)!.id,
      'hide',
      'DATA_ERROR',
    );
    expect(result.status).toBe('hidden');
    expect(result.recalculation).toBe('pending');

    const hidden = gateway.store.list().find((o: EvaluationObservation) => o.cellId === cellId)!;
    expect(hidden.status).toBe('hidden');

    const journal = await gateway.getModerationJournal();
    expect(journal).toHaveLength(1);
    expect(journal[0]).toMatchObject({
      action: 'hide',
      reasonCode: 'DATA_ERROR',
      reasonLabel: 'Ошибка данных замера',
      observationId: hidden.id,
    });

    await gateway.moderateObservation(hidden.id, 'restore', 'DATA_ERROR');
    expect(gateway.store.list().find((o: EvaluationObservation) => o.cellId === cellId)!.status).toBe('active');
    expect((await gateway.getModerationJournal()).map((entry) => entry.action)).toEqual([
      'hide',
      'restore',
    ]);
  });

  it('админ-список отдаёт записи без авторов и с агрегированными показателями (US-09)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    const rows = await gateway.getAdminObservations();
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(['guest', 'member']).toContain(row.authorKind);
      expect(row.occurredAt).toBeTruthy();
      if (row.kind === 'failure-event') {
        expect(row.downloadMbps).toBeNull();
      }
    }
  });

  it('участник видит только свои записи и удаляет свой вклад (US-10)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    gateway.store.setRole('member');

    const attemptId = crypto.randomUUID();
    const session = await gateway.createTestSession(
      { attemptId, trafficLimitBytes: 1024 },
      'token',
      'key',
    );
    const cellId = 'demo-izh-v1:15:15';
    await gateway.submitObservation(buildMeasurement(attemptId, session.id, cellId), 'token', 'key');

    const mine = await gateway.getMyObservations();
    expect(mine).toHaveLength(1);
    expect(mine[0]!.cellId).toBe(cellId);


    await expect(gateway.deleteObservation(crypto.randomUUID())).rejects.toThrow('DEMO_FORBIDDEN');

    await gateway.deleteObservation(mine[0]!.id);
    expect(await gateway.getMyObservations()).toHaveLength(0);
    expect(gateway.store.list().filter((o: EvaluationObservation) => o.attemptId === attemptId)).toHaveLength(0);

    expect(gateway.store.listDeletionEvents().length).toBeGreaterThan(0);
  });

  it('удаление аккаунта убирает все записи и завершает сессию (US-10)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    gateway.store.setRole('member');
    for (let i = 0; i < 2; i += 1) {
      const attemptId = crypto.randomUUID();
      const session = await gateway.createTestSession(
        { attemptId, trafficLimitBytes: 1024 },
        `token-${i}`,
        `key-${i}`,
      );
      await gateway.submitObservation(buildMeasurement(attemptId, session.id, 'demo-izh-v1:15:15'), `token-${i}`, `key-${i}`);
    }

    const result = await gateway.deleteAccount();
    expect(result.status).toBe('accepted');



    expect(await gateway.getMyObservations()).toHaveLength(0);
    expect(gateway.store.list().filter((o: EvaluationObservation) => o.authorId === DEMO_MEMBER_ID)).toHaveLength(0);
    expect(gateway.store.role).toBe('guest');
  });

  it('гость не имеет доступа к операциям аккаунта (US-05/10)', async () => {
    const gateway = new InMemoryGateway(new Date(NOW));
    gateway.store.setRole('guest');
    expect(await gateway.getMyObservations()).toHaveLength(0);
    await expect(gateway.deleteObservation(crypto.randomUUID())).rejects.toThrow('DEMO_FORBIDDEN');
    await expect(gateway.deleteAccount()).rejects.toThrow('DEMO_FORBIDDEN');
  });
});
