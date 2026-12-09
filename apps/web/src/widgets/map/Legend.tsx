import { Card, Text } from '@mantine/core';
import { LegendList } from './legend-list';

export function Legend() {
  return (
    <Card
      className="map-overlay map-overlay--legend"
      shadow="sm"
      padding="xs"
      radius="md"
      withBorder
      visibleFrom="md"
    >
      <Text size="xs" fw={600} mb={2}>
        Легенда
      </Text>
      <LegendList />
    </Card>
  );
}
