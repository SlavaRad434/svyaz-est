import { Badge, Box, Button, Popover, Stack, Text, UnstyledButton } from '@mantine/core';
import { useState } from 'react';
import { DemoRoleSwitch } from './DemoRoleSwitch';

export function DemoMenu() {
  const [opened, setOpened] = useState(false);

  return (
    <Popover width={300} position="bottom-start" withArrow shadow="md" opened={opened} onChange={setOpened}>
      <Popover.Target>
        <UnstyledButton title="Режим разработки" onClick={() => setOpened((v) => !v)}>
          <Badge variant="light" color="blue">
            DEV
          </Badge>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="sm">
          <Text size="xs" c="dimmed">
            Подключено к серверу apps/api: данные в PostgreSQL, вход через провайдера.
            Переключатель роли использует dev-вход и работает только при
            ENABLE_DEV_LOGIN=1.
          </Text>
          <Box>
            <Text size="xs" fw={600} mb={4}>
              Роль (dev-вход)
            </Text>
            <DemoRoleSwitch />
          </Box>
          <Button
            variant="light"
            size="compact-sm"
            onClick={() => {
              void fetch(`${api.url}/auth/logout`, { method: 'POST', credentials: 'include' });
              window.location.reload();
            }}
          >
            Сбросить сессию
          </Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

import { api } from '@/shared/api/gateway';
