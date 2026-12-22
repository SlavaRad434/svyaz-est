import type {
  FailureEventInput,
  MeasurementInput,
  TestSession,
} from '@svyaz-est/contracts';
import { DEMO_METHOD_VERSION } from '@/shared/api/DemoGateway';
import type { DemoTestRequest, DemoTestResult } from './simulator';

const CF_DOWN = 'https://speed.cloudflare.com/__down';
const CF_UP = 'https://speed.cloudflare.com/__up';

const PING_ATTEMPTS = 5;

const DOWNLOAD_CHUNK_BYTES = 2_000_000;

const UPLOAD_BYTES = 1_000_000;

const SPEED_FLOOR_MBPS = 0.05;

function toMbps(bytes: number, elapsedMs: number): number {
  if (elapsedMs <= 0) {
    return 0;
  }
  return (bytes * 8) / (elapsedMs / 1000) / 1_000_000;
}

async function fetchWithTimeout(url: string, init: RequestInit, signal: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const onOuterAbort = () => controller.abort();
  signal.addEventListener('abort', onOuterAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onOuterAbort);
  }
}

async function measureRtt(
  signal: AbortSignal,
  onStage: DemoTestRequest['onStage'],
): Promise<number> {
  const samples: number[] = [];
  for (let i = 0; i < PING_ATTEMPTS; i += 1) {
    const started = performance.now();
    const response = await fetchWithTimeout(`${CF_DOWN}?bytes=0&nonce=${crypto.randomUUID()}`, { method: 'GET' }, signal);
    await response.arrayBuffer();
    samples.push(performance.now() - started);
    onStage({
      phase: 'probe',
      label: `Проверка отклика (${i + 1}/${PING_ATTEMPTS})`,
      progress: (i + 1) / PING_ATTEMPTS,
      rttMs: Math.round(Math.min(...samples)),
    });
  }
  samples.sort((a, b) => a - b);
  return samples[Math.floor(samples.length / 2)]!;
}

async function measureDownload(
  totalBytes: number,
  signal: AbortSignal,
  onStage: DemoTestRequest['onStage'],
): Promise<number> {
  const chunks = Math.max(2, Math.min(6, Math.floor(totalBytes / DOWNLOAD_CHUNK_BYTES)));
  const chunkBytes = Math.floor(totalBytes / chunks);
  let total = 0;
  let elapsed = 0;
  for (let i = 0; i < chunks; i += 1) {
    const started = performance.now();
    const response = await fetchWithTimeout(
      `${CF_DOWN}?bytes=${chunkBytes}&nonce=${crypto.randomUUID()}`,
      { method: 'GET' },
      signal,
    );
    const buffer = await response.arrayBuffer();
    elapsed += performance.now() - started;
    total += buffer.byteLength;
    const progress = (i + 1) / chunks;
    onStage({ phase: 'download', label: 'Загрузка', progress: progress * 0.95 });
  }
  return Math.max(toMbps(total, elapsed), SPEED_FLOOR_MBPS);
}

async function measureUpload(
  budgetBytes: number,
  signal: AbortSignal,
  onStage: DemoTestRequest['onStage'],
): Promise<number> {
  // text/plain — safelisted Content-Type: POST уходит без CORS-preflight.
  const payload = '0'.repeat(Math.min(UPLOAD_BYTES, budgetBytes));
  const bytes = payload.length;
  const started = performance.now();
  const response = await fetchWithTimeout(
    `${CF_UP}?nonce=${crypto.randomUUID()}`,
    { method: 'POST', body: payload },
    signal,
  );
  await response.arrayBuffer();
  const mbps = toMbps(bytes, performance.now() - started);
  onStage({ phase: 'upload', label: 'Отправка', progress: 1 });
  return Math.max(mbps, SPEED_FLOOR_MBPS);
}

export async function runRealTest(
  session: TestSession,
  request: DemoTestRequest,
): Promise<DemoTestResult> {
  const { signal, onStage } = request;
  let failedAt: FailureEventInput['stage'] = 'download';
  try {
    onStage({ phase: 'preparation', label: 'Подготовка теста', progress: 0.05 });

    const rttMs = Math.round(await measureRtt(signal, onStage));

    const uploadBudget = Math.min(UPLOAD_BYTES, session.trafficLimitBytes);
    const downloadBudget = Math.max(DOWNLOAD_CHUNK_BYTES, session.trafficLimitBytes - uploadBudget);
    const downloadMbps = await measureDownload(downloadBudget, signal, onStage);
    failedAt = 'upload';
    const uploadMbps = await measureUpload(uploadBudget, signal, onStage);

    onStage({ phase: 'finishing', label: 'Расчёт результата', progress: 1 });

    const input: MeasurementInput = {
      operatorId: 'operator-mts',
      networkType: '4g',
      transport: 'cellular',
      vpn: 'not-detected',
      environment: 'outdoor',
      metadataProvenance: {
        operatorId: 'demo-simulated',
        networkType: 'demo-simulated',
        transport: 'demo-simulated',
        vpn: 'demo-simulated',
        environment: 'demo-simulated',
      },
      attemptId: session.attemptId,
      testSessionId: session.id,
      gridVersion: request.gridVersion,
      cellId: request.cellId,
      occurredAt: new Date().toISOString(),
      downloadMbps: Number(downloadMbps.toFixed(1)),
      uploadMbps: Number(uploadMbps.toFixed(1)),
      rttMs,
      source: 'builtin-speed-test',
      inputMethod: 'automatic',
      methodVersion: DEMO_METHOD_VERSION,
    };
    return { kind: 'publishable', input };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { kind: 'cancelled' };
    }
    const input: FailureEventInput = {
      operatorId: null,
      networkType: 'unknown',
      transport: 'unknown',
      vpn: 'unknown',
      environment: 'unknown',
      metadataProvenance: {
        operatorId: 'unavailable',
        networkType: 'unavailable',
        transport: 'unavailable',
        vpn: 'unavailable',
        environment: 'unavailable',
      },
      attemptId: session.attemptId,
      testSessionId: session.id,
      gridVersion: request.gridVersion,
      cellId: request.cellId,
      occurredAt: new Date().toISOString(),
      stage: failedAt,
      errorCode: 'NETWORK_ERROR',
      source: 'builtin-speed-test',
      methodVersion: DEMO_METHOD_VERSION,
    };
    return { kind: 'failure', input };
  }
}
