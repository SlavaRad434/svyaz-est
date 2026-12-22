import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ActionIcon,
  Button,
  Divider,
  Group,
  HoverCard,
  Loader,
  Modal,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import { useRole } from '@/shared/app-state/roles';
import { appState } from '@/shared/app-state/appState';
import { gateway } from '@/shared/api/gateway';
import { api } from '@/shared/api/api';
import { YandexIcon } from './YandexIcon';
import { UserIcon } from './UserIcon';

export function AccountButton() {
  const navigate = useNavigate();
  const { guest } = useRole();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = useCallback(async () => {
    setDeleting(true);
    try {
      await gateway.deleteAccount();
      appState.setRole('guest');
      appState.bump();
      setDeleteOpen(false);
      navigate('/');
    } finally {
      setDeleting(false);
    }
  }, [navigate]);

  if (guest) {
    if (api.mode === 'http') {
      return (
        <Button
          size="compact-md"
          variant="default"
          className="tap-target"
          rightSection={<YandexIcon />}
          onClick={() => window.location.assign(`${api.url}/auth/yandex`)}
        >
          Вход
        </Button>
      );
    }
    return (
      <Button
        component={Link}
        to="/login"
        size="compact-md"
        variant="default"
        className="tap-target"
        rightSection={<YandexIcon />}
      >
        Вход
      </Button>
    );
  }

  return (
    <>
      <HoverCard width={200} position="bottom-end" shadow="md" withinPortal>
        <HoverCard.Target>
          <Tooltip label="Аккаунт" openDelay={300}>
            <ActionIcon variant="default" size="lg" className="tap-target" aria-label="Аккаунт">
              <UserIcon />
            </ActionIcon>
          </Tooltip>
        </HoverCard.Target>
        <HoverCard.Dropdown>
          <Stack gap="xs">
            <Text size="sm" fw={600}>
              Вы вошли
            </Text>
            <Button
              component={Link}
              to="/me"
              variant="subtle"
              size="compact-sm"
              justify="flex-start"
            >
              Мои записи
            </Button>
            <Divider my={2} />
            <Button
              variant="subtle"
              size="compact-sm"
              justify="flex-start"
              onClick={() => appState.setRole('guest')}
            >
              Выйти
            </Button>
            <Button
              variant="subtle"
              color="red"
              size="compact-sm"
              justify="flex-start"
              onClick={() => setDeleteOpen(true)}
            >
              Удалить аккаунт
            </Button>
          </Stack>
        </HoverCard.Dropdown>
      </HoverCard>

      <Modal
        opened={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Удалить аккаунт?"
        centered
        size="sm"
      >
        <Stack gap="md">
          <Text size="sm">
            Ваши замеры останутся на карте, но станут анонимными. Войти повторно можно в
            любой момент — создастся новый аккаунт. Действие необратимо.
          </Text>
          <Group justify="flex-end">
            <Button variant="light" onClick={() => setDeleteOpen(false)}>
              Отмена
            </Button>
            <Button color="red" onClick={() => void confirmDelete()} loading={deleting}>
              {deleting ? <Loader size="xs" color="white" /> : 'Удалить аккаунт'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
