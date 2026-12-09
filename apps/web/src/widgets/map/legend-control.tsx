import { Button, Popover, Text } from '@mantine/core';
import { LegendList } from './legend-list';

export function LegendControl() {
  return (
    <Popover position="top-end" withArrow shadow="md">
      <Popover.Target>
        <Button
          className="map-overlay map-overlay--legend"
          variant="default"
          size="compact-xs"
          hiddenFrom="md"
        >
          Легенда
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Text size="xs" fw={600} mb={4}>
          Легенда
        </Text>
        <LegendList />
      </Popover.Dropdown>
    </Popover>
  );
}
