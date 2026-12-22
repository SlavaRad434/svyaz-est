import { Loader, Stack, Text } from '@mantine/core';
import type { DemoTestStage } from '@/features/test-run/simulator';
import { UserIcon } from '@/widgets/header/UserIcon';

const RADIUS = 64;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function PhaseIcon({ stage }: { stage: DemoTestStage }) {
  if (stage.phase === 'preparation' || stage.phase === 'finishing') {
    return (
      <Loader size="md" type="dots" />
    );
  }
  if (stage.phase === 'probe') {
    return (
      <div className="test-radar">
        <span className="test-radar__ring" />
        <span className="test-radar__ring" />
        <span className="test-radar__ring" />
        <UserIcon size={26} />
      </div>
    );
  }
  const arrow = stage.phase === 'download' ? '↓' : '↑';
  return (
    <div className="test-float" style={{ fontSize: 40, fontWeight: 700, color: '#1f5fd0' }}>
      {arrow}
    </div>
  );
}

export function TestGauge({ stage }: { stage: DemoTestStage }) {
  const progress = Math.max(0, Math.min(1, stage.progress));
  const offset = CIRCUMFERENCE * (1 - progress);
  const liveMbps = 'mbps' in stage && stage.mbps !== undefined ? stage.mbps : null;
  const rtt = stage.phase === 'probe' && stage.rttMs !== null ? stage.rttMs : null;
  return (
    <Stack align="center" gap="xs">
      <div style={{ position: 'relative', width: 148, height: 148 }}>
        <svg className="test-gauge" width="148" height="148" viewBox="0 0 148 148">
          <circle
            className="test-gauge__track"
            cx="74"
            cy="74"
            r={RADIUS}
            fill="none"
            strokeWidth="10"
          />
          <circle
            className="test-gauge__value"
            cx="74"
            cy="74"
            r={RADIUS}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
          }}
        >
          <PhaseIcon stage={stage} />
        </div>
      </div>
      <Text fw={600}>{stage.label}</Text>
      {liveMbps !== null && (
        <Text className="test-metric test-metric--live" size="xl" fw={700}>
          {liveMbps} Мбит/с
        </Text>
      )}
      {rtt !== null && (
        <Text className="test-metric test-metric--live" size="xl" fw={700}>
          {rtt} мс
        </Text>
      )}
    </Stack>
  );
}
