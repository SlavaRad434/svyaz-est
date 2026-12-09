import { List } from '@mantine/core';
import type { CellStatus } from '@svyaz-est/contracts';
import { STATUS_COLORS, STATUS_LABELS } from '@/shared/labels/labels';

const ORDER: CellStatus[] = ['green', 'yellow', 'red', 'insufficient_data'];

export function LegendList() {
  return (
    <List size="xs" spacing={4} listStyleType="none">
      {ORDER.map((status) => (
        <List.Item
          key={status}
          icon={
            <span
              style={{
                display: 'inline-block',
                width: 10,
                height: 10,
                borderRadius: 2,
                background: STATUS_COLORS[status],
              }}
            />
          }
        >
          {STATUS_LABELS[status]}
        </List.Item>
      ))}
    </List>
  );
}
