import { SegmentedControl } from '@mantine/core';
import { useSyncExternalStore } from 'react';
import { appState } from '@/shared/app-state/appState';
import type { DemoRole } from '@/shared/app-state/roles';

export function DemoRoleSwitch() {
  const { role } = useSyncExternalStore(appState.subscribe, appState.getSnapshot);
  return (
    <SegmentedControl
      size="xs"
      data={[
        { value: 'guest', label: 'Гость' },
        { value: 'member', label: 'Участник' },
        { value: 'admin', label: 'Админ' },
      ]}
      value={role}
      onChange={(value) => appState.setRole(value as DemoRole)}
    />
  );
}
