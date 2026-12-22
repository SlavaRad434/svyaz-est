import { useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Modal,
  Select,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core';
import type { ObservationReceipt } from '@svyaz-est/contracts';
import { gateway } from '@/shared/api/gateway';
import { notify } from '@/shared/api/notify';
import { api } from '@/shared/api/api';
import { useRole } from '@/shared/app-state/roles';
import { DEMO_TRAFFIC_LIMIT_BYTES, DEMO_DURATION_LIMIT_MS } from '@/shared/api/DemoGateway';
import {
  runDemoTest,
  type DemoTestContext,
  type DemoTestOutcomePreset,
  type DemoTestResult,
  type DemoTestStage,
} from '@/features/test-run/simulator';
import { runRealTest } from '@/features/test-run/probe';
import { pendingQueue } from '@/features/test-run/queue';
import { flushPendingQueue } from '@/features/test-run/delivery';
import { TestGauge } from './TestGauge';

const NETWORK_LABELS: Record<string, string> = {
  '2g': '2G',
  '3g': '3G',
  '4g': '4G',
  unknown: 'тип сети неизвестен',
};

function ContextBadges({ context }: { context: DemoTestContext | null }) {
  if (!context) {
    return null;
  }
  return (
    <Group gap="xs">
      <Badge variant="light" color={context.cellId ? 'blue' : 'gray'}>
        {context.cellId ? `Квадрат: ${context.cellId}` : 'Геолокация не определена'}
      </Badge>
      <Badge variant="light" color="blue">{NETWORK_LABELS[context.networkType] ?? context.networkType}</Badge>
      <Badge variant="light" color="blue">
        {context.transport === 'unknown' ? 'транспорт неизвестен' : context.transport}
      </Badge>
      {!context.operatorKnown && (
        <Badge variant="light" color="gray">оператор недоступен из браузера</Badge>
      )}
    </Group>
  );
}

type Phase =
  | { name: 'idle' }
  | { name: 'creating' }
  | { name: 'running'; stage: DemoTestStage }
  | { name: 'submitting' }
  | {
      name: 'done';
      result: DemoTestResult;
      receipt: ObservationReceipt | null;
      submitError: string | null;
      pending: number;
    };

const OUTCOME_PRESETS = [
  { value: 'success', label: 'Успешный замер' },
  { value: 'mixed', label: 'Случайный исход' },
  { value: 'failure', label: 'Сбой сети (событие ошибки)' },
  { value: 'location-denied', label: 'Геолокация недоступна' },
  { value: 'unknown-metadata', label: 'Метаданные недоступны' },
];

export function TestModal() {
  const navigate = useNavigate();
  const [opened, setOpened] = useState(false);
  const [preset, setPreset] = useState<DemoTestOutcomePreset>('success');
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const abortRef = useRef<AbortController | null>(null);
  const [context, setContext] = useState<DemoTestContext | null>(null);
  const { guest } = useRole();

  const trafficMb = Math.round(DEMO_TRAFFIC_LIMIT_BYTES / (1024 * 1024));

  const start = useCallback(async () => {
    const attemptId = crypto.randomUUID();
    const attemptToken = crypto.randomUUID();
    const idempotencyKey = crypto.randomUUID();
    setPhase({ name: 'creating' });
    try {
      const session = await gateway.createTestSession(
        { attemptId, trafficLimitBytes: DEMO_TRAFFIC_LIMIT_BYTES },
        attemptToken,
        idempotencyKey,
      );
      const controller = new AbortController();
      abortRef.current = controller;
      setPhase({ name: 'running', stage: { phase: 'preparation', label: 'Подготовка', progress: 0 } });
      setContext(null);
      const request = {
        outcome: preset,
        cellId: 'demo-izh-v1:0:0',
        gridVersion: 'demo-izh-v1',
        signal: controller.signal,
        onStage: (stage: DemoTestStage) => setPhase({ name: 'running', stage }),
        onContext: (value: DemoTestContext) => setContext(value),
      };
      const result =
        api.mode === 'http'
          ? await runRealTest(session, request)
          : await runDemoTest(session, request);
      if (result.kind === 'cancelled') {
        setPhase({ name: 'done', result, receipt: null, submitError: null, pending: pendingQueue.list().length });
        return;
      }
      if (result.kind === 'local-only') {
        setPhase({ name: 'done', result, receipt: null, submitError: null, pending: pendingQueue.list().length });
        return;
      }

      pendingQueue.enqueue({
        input: result.input,
        attemptToken,
        idempotencyKey,
        enqueuedAt: new Date().toISOString(),
      });
      setPhase({ name: 'submitting' });
      let receipt: ObservationReceipt | null = null;
      await flushPendingQueue((value) => {
        receipt = value;
      });
      setPhase({ name: 'done', result, receipt, submitError: null, pending: pendingQueue.list().length });
    } catch (error) {
      // Ошибка сессии — не состояние результата замера, а сбой запроса: в нотифайер и на старт.
      notify.error('Не удалось создать тестовую сессию', error);
      setPhase({ name: 'idle' });
    } finally {
      abortRef.current = null;
    }
  }, [preset]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const reset = useCallback(() => setPhase({ name: 'idle' }), []);

  const retryDelivery = useCallback(async () => {
    let receipt: ObservationReceipt | null = null;
    try {
      await flushPendingQueue((value) => {
        receipt = receipt ?? value;
      });
    } catch {
      /* ошибка доставки фиксируется в очереди, записи остаются сохранёнными */
    }
    setPhase((current) => {
      if (current.name !== 'done') {
        return current;
      }
      return {
        ...current,
        receipt: current.receipt ?? receipt,
        pending: pendingQueue.list().length,
      };
    });
  }, []);

  const close = useCallback(() => {
    abortRef.current?.abort();
    setOpened(false);
    reset();
  }, [reset]);

  return (
    <>
      <Button size="compact-md" className="tap-target" onClick={() => setOpened(true)}>
        Запустить тест
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        title={
          <Group justify="space-between" w="100%">
            <Text fw={700} size="lg">Тест связи</Text>
            {api.mode === 'demo' && (
              <Badge variant="light" color="orange">Демо</Badge>
            )}
          </Group>
        }
        size="md"
        centered
        closeOnClickOutside={phase.name !== 'running'}
        closeOnEscape={phase.name !== 'running'}
        withCloseButton={phase.name !== 'running'}
      >
        <Stack gap="md">
          <Text size="xs" c="dimmed">
            Лимит трафика: <b>{trafficMb} МБ</b> · Длительность: не более{' '}
            <b>{Math.round(DEMO_DURATION_LIMIT_MS / 1000)} секунд</b> ·{' '}
            {guest ? 'без привязки к аккаунту' : 'от имени аккаунта участника'}
          </Text>

          {phase.name === 'idle' && (
            <Stack gap="sm">
              {api.mode === 'demo' ? (
                <Select
                  label="Демо-исход теста"
                  data={OUTCOME_PRESETS}
                  value={preset}
                  onChange={(value) => value && setPreset(value as DemoTestOutcomePreset)}
                  allowDeselect={false}
                />
              ) : (
                <Text size="xs" c="dimmed">
                  Пинг, загрузка и отдача считаются по переданным байтам до твоего
                  измерительного узла; лимит трафика берётся из тестовой сессии.
                </Text>
              )}
              <Button onClick={() => void start()} className="tap-target" size="md">
                Запустить тест
              </Button>
            </Stack>
          )}

          {phase.name === 'creating' && (
            <Group gap="xs" justify="center" p="xl">
              <Loader size="sm" />
              <Text size="sm" c="dimmed">Создаётся тестовая сессия...</Text>
            </Group>
          )}

          {phase.name === 'running' && (
            <Stack align="center" gap="md" p="sm">
              <ContextBadges context={context} />
              <TestGauge stage={phase.stage} />
              <Button variant="light" color="red" onClick={cancel} className="tap-target">
                Отменить
              </Button>
            </Stack>
          )}

          {phase.name === 'submitting' && (
            <Group gap="xs" justify="center" p="xl">
              <Loader size="sm" />
              <Text size="sm" c="dimmed">Отправляется наблюдение...</Text>
            </Group>
          )}

          {phase.name === 'done' && (
            <TestResultView
              phase={phase}
              onMap={() => {
                close();
                navigate('/');
              }}
              onRepeat={reset}
              onRetryDelivery={() => void retryDelivery()}
            />
          )}
        </Stack>
      </Modal>
    </>
  );
}

function TestResultView({
  phase,
  onMap,
  onRepeat,
  onRetryDelivery,
}: {
  phase: Extract<Phase, { name: 'done' }>;
  onMap: () => void;
  onRepeat: () => void;
  onRetryDelivery: () => void;
}) {
  const { result, receipt, submitError, pending } = phase;
  const resultContext: DemoTestContext | null =
    result.kind === 'publishable'
      ? {
          cellId: result.input.cellId,
          networkType: result.input.networkType,
          transport: result.input.transport,
          operatorKnown: result.input.operatorId !== null,
        }
      : null;
  if (submitError) {
    return (
      <Stack gap="sm">
        <Alert color="red" title="Не удалось подтвердить отправку">{submitError}</Alert>
        <PendingNotice pending={pending} onRetryDelivery={onRetryDelivery} />
        <ResultActions onMap={onMap} onRepeat={onRepeat} />
      </Stack>
    );
  }
  if (result.kind === 'cancelled') {
    return (
      <Stack gap="sm">
        <Alert color="gray" title="Тест отменён">Отмена не создаёт события сетевой ошибки.</Alert>
        <PendingNotice pending={pending} onRetryDelivery={onRetryDelivery} />
        <ResultActions onMap={onMap} onRepeat={onRepeat} />
      </Stack>
    );
  }
  if (result.kind === 'local-only') {
    return (
      <Stack gap="sm">
        <Alert color="orange" title="Геолокация недоступна">
          Результат сохранён локально и показан ниже. Публикация на карте невозможна:
          место определить не удалось, поля для ручного ввода отсутствуют.
        </Alert>
        <TestMetrics
          downloadMbps={result.metrics.downloadMbps}
          uploadMbps={result.metrics.uploadMbps}
          rttMs={result.metrics.rttMs}
        />
        <ResultActions onMap={onMap} onRepeat={onRepeat} />
      </Stack>
    );
  }
  if (result.kind === 'failure') {
    return (
      <Stack gap="sm">
        <Alert color="red" title="Тест не завершён — зафиксировано событие ошибки">
          Этап: {result.input.stage}, код: {result.input.errorCode}. Событие хранится
          отдельно от замеров скорости и не превращается в нулевую скорость.
        </Alert>
        {receipt && (
          <Text size="sm" c="dimmed">
            Запись принята {receipt.submittedAt} — она учитывается в счётчике событий
            ошибок ячейки.
          </Text>
        )}
        <PendingNotice pending={pending} onRetryDelivery={onRetryDelivery} />
        <ResultActions onMap={onMap} onRepeat={onRepeat} />
      </Stack>
    );
  }
  const excludedByMetadata =
    result.input.operatorId === null || result.input.transport === 'unknown';
  return (
    <Stack gap="sm">
      <ContextBadges context={resultContext} />
      <Alert color={pending > 0 ? 'orange' : 'green'} title={pending > 0 ? 'Замер выполнен, отправка не подтверждена' : 'Замер выполнен и принят'}>
        {pending > 0
          ? 'Результат сохранён в локальной очереди и будет доставлен автоматически при восстановлении связи.'
          : excludedByMetadata
            ? 'Запись сохранена, но не входит в мобильный рейтинг: метаданные недоступны.'
            : 'Запись сохранена и участвует в оценке ячейки после общих проверок.'}
        {receipt && ` Квитанция ${receipt.id.slice(0, 8)}... от ${receipt.submittedAt}.`}
      </Alert>
      <TestMetrics
        downloadMbps={result.input.downloadMbps}
        uploadMbps={result.input.uploadMbps}
        rttMs={result.input.rttMs}
      />
      <PendingNotice pending={pending} onRetryDelivery={onRetryDelivery} />
      <ResultActions onMap={onMap} onRepeat={onRepeat} />
    </Stack>
  );
}

function ResultActions({ onMap, onRepeat }: { onMap: () => void; onRepeat: () => void }) {
  return (
    <Group>
      <Button onClick={onMap} className="tap-target">К карте</Button>
      <Button variant="light" onClick={onRepeat} className="tap-target">
        Повторить тест
      </Button>
    </Group>
  );
}

function PendingNotice({
  pending,
  onRetryDelivery,
}: {
  pending: number;
  onRetryDelivery: () => void;
}) {
  if (pending <= 0) {
    return null;
  }
  return (
    <Group justify="space-between" gap="xs" wrap="nowrap">
      <Text size="sm" c="orange">
        В локальной очереди: <b>{pending}</b> — доставка повторится автоматически.
      </Text>
      <Button variant="light" size="compact-sm" onClick={onRetryDelivery} style={{ flexShrink: 0 }}>
        Доставить сейчас
      </Button>
    </Group>
  );
}

function TestMetrics({
  downloadMbps,
  uploadMbps,
  rttMs,
}: {
  downloadMbps: number;
  uploadMbps: number;
  rttMs: number;
}) {
  return (
    <SimpleGrid cols={3}>
      <Card withBorder radius="md" p="sm" className="test-metric">
        <Text size="xs" c="dimmed">Загрузка</Text>
        <Text className="test-metric__value" fw={700} size="lg">
          {downloadMbps.toFixed(1)}
        </Text>
        <Text size="xs" c="dimmed">Мбит/с</Text>
      </Card>
      <Card withBorder radius="md" p="sm" className="test-metric">
        <Text size="xs" c="dimmed">Отдача</Text>
        <Text className="test-metric__value" fw={700} size="lg">
          {uploadMbps.toFixed(1)}
        </Text>
        <Text size="xs" c="dimmed">Мбит/с</Text>
      </Card>
      <Card withBorder radius="md" p="sm" className="test-metric">
        <Text size="xs" c="dimmed">Задержка</Text>
        <Text className="test-metric__value" fw={700} size="lg">
          {rttMs}
        </Text>
        <Text size="xs" c="dimmed">мс</Text>
      </Card>
    </SimpleGrid>
  );
}
