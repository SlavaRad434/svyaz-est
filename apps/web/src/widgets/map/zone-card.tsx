import { Card } from '@mantine/core';
import type { CellSummary } from '@svyaz-est/contracts';
import { ZoneCardContent } from './zone-card-content';

export interface ZoneCardContentProps {
  summary: CellSummary;
  operatorName?: string;
  onClose: () => void;
}

export function ZoneCard({ summary, operatorName, onClose }: ZoneCardContentProps) {
  return (
    <Card className="zone-card-dock" shadow="md" padding="md" radius="md" withBorder visibleFrom="md">
      <ZoneCardContent summary={summary} operatorName={operatorName} onClose={onClose} />
    </Card>
  );
}
