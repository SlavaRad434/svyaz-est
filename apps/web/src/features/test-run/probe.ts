import type {
  FailureEventInput,
  MeasurementInput,
  TestSession,
} from '@svyaz-est/contracts';
import { DEMO_GRID, resolveCell } from '@svyaz-est/domain';
import { DEMO_METHOD_VERSION } from '@/shared/api/DemoGateway';
import type { DemoTestRequest, DemoTestResult } from './simulator';

// Замер идёт на probe-ручки своего API: VITE_PROBE_URL либо VITE_API_URL.
const PROBE_BASE = ((import.meta.env.VITE_PROBE_URL as string | undefined) ?? (import.meta.env.VITE_API_URL as string))
  .replace(/\/$/, '');
const DOWN_URL = (bytes: string) => `${PROBE_BASE}/probe/download?bytes=${bytes}`;
const UP_URL = () => `${PROBE_BASE}/probe/upload`;
const PING_URL = () => `${PROBE_BASE}/probe/ping?nonce=`;

const PING_ATTEMPTS = 7;

const DOWNLOAD_PARALLEL = 5;

const DOWNLOAD_CHUNK_BYTES = 2_000_000;

const UPLOAD_PARALLEL = 3;

const UPLOAD_STREAM_BYTES = 700_000;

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
  const timer = setTimeout(() => controller.abort(), 20_000);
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
  // Минимум, а не медиана: он ближе всего к «чистой» задержке канала.
  let minMs = Number.POSITIVE_INFINITY;
  for (let i = 0; i < PING_ATTEMPTS; i += 1) {
    const started = performance.now();
    const response = await fetchWithTimeout(
      PING_URL() + crypto.randomUUID(),
      { method: 'GET' },
      signal,
    );
    await response.arrayBuffer();
    minMs = Math.min(minMs, performance.now() - started);
    onStage({
      phase: 'probe',
      label: `Проверка отклика (${i + 1}/${PING_ATTEMPTS})`,
      progress: (i + 1) / PING_ATTEMPTS,
      rttMs: Math.round(minMs),
    });
  }
  return minMs;
}

async function measureDownload(
  totalBytes: number,
  signal: AbortSignal,
  onStage: DemoTestRequest['onStage'],
): Promise<number> {
  // Параллельные потоки — как в реальных спидтестах: один TCP-поток не раскрывает канал.
  const streams = Math.min(DOWNLOAD_PARALLEL, Math.max(2, Math.floor(totalBytes / DOWNLOAD_CHUNK_BYTES)));
  const chunkBytes = Math.floor(totalBytes / streams);
  const started = performance.now();
  let done = 0;
  let total = 0;
  const workers = Array.from({ length: streams }, async () => {
    const response = await fetchWithTimeout(
      DOWN_URL(String(chunkBytes)) + '&nonce=' + crypto.randomUUID(),
      { method: 'GET' },
      signal,
    );
    const buffer = await response.arrayBuffer();
    total += buffer.byteLength;
    done += 1;
    onStage({
      phase: 'download',
      label: 'Загрузка',
      progress: (done / streams) * 0.95,
      mbps: Number(toMbps(total, performance.now() - started).toFixed(1)),
    });
  });
  await Promise.all(workers);
  const elapsed = performance.now() - started;
  return Math.max(toMbps(total, elapsed), SPEED_FLOOR_MBPS);
}

async function measureUpload(
  budgetBytes: number,
  signal: AbortSignal,
  onStage: DemoTestRequest['onStage'],
): Promise<number> {
  // text/plain — safelisted Content-Type: POST уходит без CORS-preflight.
  const streamBytes = Math.min(UPLOAD_STREAM_BYTES, Math.floor(budgetBytes / UPLOAD_PARALLEL));
  const payload = '0'.repeat(streamBytes);
  const started = performance.now();
  let done = 0;
  let total = 0;
  const workers = Array.from({ length: UPLOAD_PARALLEL }, async () => {
    const response = await fetchWithTimeout(
      UP_URL() + '?nonce=' + crypto.randomUUID(),
      { method: 'POST', body: payload },
      signal,
    );
    await response.arrayBuffer();
    total += payload.length;
    done += 1;
    onStage({
      phase: 'upload',
      label: 'Отправка',
      progress: (done / UPLOAD_PARALLEL) * 0.98,
      mbps: Number(toMbps(total, performance.now() - started).toFixed(1)),
    });
  });
  await Promise.all(workers);
  const elapsed = performance.now() - started;
  onStage({ phase: 'upload', label: 'Отправка', progress: 1 });
  return Math.max(toMbps(total, elapsed), SPEED_FLOOR_MBPS);
}

interface Located {
  cellId: string;
  gridVersion: string;
}

function currentPosition(timeoutMs = 12_000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('GEOLOCATION_UNSUPPORTED'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: timeoutMs,
      maximumAge: 30_000,
    });
  });
}

function connectionInfo(): {
  networkType: MeasurementInput['networkType'];
  transport: MeasurementInput['transport'];
  provenance: string;
} {
  // Network Information API есть только в Chromium: чего нет — оставляем известное из демо-профиля.
  const connection = (navigator as Navigator & { connection?: { effectiveType?: string; type?: string } })
    .connection;
  if (!connection) {
    return { networkType: '4g', transport: 'cellular', provenance: 'demo-simulated' };
  }
  const effective = connection.effectiveType ?? '';
  const networkType: MeasurementInput['networkType'] =
    effective === '2g' || effective === '3g' || effective === '4g'
      ? effective
      : effective === 'slow-2g'
        ? '2g'
        : 'unknown';
  const transport: MeasurementInput['transport'] =
    connection.type === 'cellular'
      ? 'cellular'
      : connection.type === 'wifi' || connection.type === 'ethernet'
        ? 'wifi'
        : 'unknown';
  return { networkType, transport, provenance: 'navigator-connection' };
}

export async function runRealTest(
  session: TestSession,
  request: DemoTestRequest,
): Promise<DemoTestResult> {
  const { signal, onStage } = request;
  let failedAt: FailureEventInput['stage'] = 'download';
  try {
    onStage({ phase: 'preparation', label: 'Запрос геолокации', progress: 0.02 });

    // Геолокация разрешается на устройстве, наружу уходит только cellId (ADR-005).
    const located: Located | null = await currentPosition()
      .then((position) => {
        const cell = resolveCell(
          { latitude: position.coords.latitude, longitude: position.coords.longitude },
          DEMO_GRID,
        );
        return cell ?? null;
      })
      .catch(() => null);

    const connection = connectionInfo();
    request.onContext?.({
      cellId: located?.cellId ?? null,
      networkType: connection.networkType,
      transport: connection.transport,
      operatorKnown: false,
    });

    const rttMs = Math.round(await measureRtt(signal, onStage));

    const uploadBudget = Math.min(UPLOAD_STREAM_BYTES * UPLOAD_PARALLEL, session.trafficLimitBytes);
    const downloadBudget = Math.max(DOWNLOAD_CHUNK_BYTES, session.trafficLimitBytes - uploadBudget);
    const downloadMbps = await measureDownload(downloadBudget, signal, onStage);
    failedAt = 'upload';
    const uploadMbps = await measureUpload(uploadBudget, signal, onStage);

    onStage({ phase: 'finishing', label: 'Расчёт результата', progress: 1 });

    const metrics = {
      downloadMbps: Number(downloadMbps.toFixed(1)),
      uploadMbps: Number(uploadMbps.toFixed(1)),
      rttMs,
    };

    if (!located) {
      return { kind: 'local-only', reason: 'LOCATION_UNAVAILABLE', metrics };
    }

    const input: MeasurementInput = {
      operatorId: 'operator-mts',
      networkType: connection.networkType,
      transport: connection.transport,
      vpn: 'not-detected',
      environment: 'outdoor',
      metadataProvenance: {
        operatorId: 'demo-simulated',
        networkType: connection.provenance,
        transport: connection.provenance,
        vpn: 'demo-simulated',
        environment: 'demo-simulated',
      },
      attemptId: session.attemptId,
      testSessionId: session.id,
      gridVersion: located.gridVersion,
      cellId: located.cellId,
      occurredAt: new Date().toISOString(),
      ...metrics,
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
