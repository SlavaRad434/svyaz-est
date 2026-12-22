import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Group,
  Loader,
  Select,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { useRole } from '@/shared/app-state/roles';
import { useAdminObservations, useCatalog, useModerateObservation, useModerationJournal } from '@/shared/api/queries';

export function ModerationPage() {
  const { role, guest } = useRole();
  const [reasonCode, setReasonCode] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const enabled = role === 'admin';

  const catalogQuery = useCatalog();
  const catalog = catalogQuery.data ?? null;
  const rowsQuery = useAdminObservations(enabled);
  const journalQuery = useModerationJournal(enabled);
  const moderate = useModerateObservation(reasonCode ?? '');

  const runModerate = useCallback(
    (observationId: string, action: 'hide' | 'restore') => {
      if (!reasonCode) {
        setActionError('Выберите причину решения — свободный текст исключён.');
        return;
      }
      setActionError(null);
      moderate.mutate({ observationId, action });
    },
    [reasonCode, moderate],
  );

  if (role !== 'admin') {
    return (
      <Stack p="md" maw={760} gap="md">
        <Title order={3}>Модерация</Title>
        <Alert color="red" title="Доступ запрещён">
          Раздел доступен только администратору. Текущая роль — {guest ? 'гость' : 'участник'}.
          Смените роль в демо-меню, чтобы увидеть панель.
        </Alert>
        <div>
          <Link to="/">← К карте</Link>
        </div>
      </Stack>
    );
  }

  return (
    <Stack p="md" gap="md">
      <Group justify="space-between">
        <Title order={3}>Модерация записей</Title>
        <Badge variant="light" color="orange">
          Демо
        </Badge>
      </Group>

      {rowsQuery.isPending && (
        <Group gap="xs">
          <Loader size="sm" />
          <Text size="sm" c="dimmed">
            Загружаются записи...
          </Text>
        </Group>
      )}

      {rowsQuery.isError && (
        <Alert color="red" title="Ошибка загрузки">
          {rowsQuery.error instanceof Error ? rowsQuery.error.message : 'Неизвестная ошибка'}
        </Alert>
      )}

      {rowsQuery.data && (
        <>
          <Card withBorder radius="md" padding="sm">
            <Box maw={420}>
              <Select
                label="Причина решения (обязательна, из справочника)"
                placeholder="Выберите причину"
                data={(catalog?.moderationReasons ?? []).map((reason) => ({
                  value: reason.code,
                  label: reason.label,
                }))}
                value={reasonCode}
                onChange={(value) => {
                  setReasonCode(value);
                  setActionError(null);
                }}
              />
            </Box>
            {actionError && (
              <Text size="sm" c="red" mt={6}>
                {actionError}
              </Text>
            )}
          </Card>

          <Card withBorder radius="md" padding="sm">
            <Table highlightOnHover verticalSpacing="xs">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Ячейка</Table.Th>
                  <Table.Th>Тип</Table.Th>
                  <Table.Th>Статус</Table.Th>
                  <Table.Th>Автор</Table.Th>
                  <Table.Th>Показатели</Table.Th>
                  <Table.Th>Решение</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rowsQuery.data.map((row) => (
                  <Table.Tr key={row.id} opacity={row.status === 'hidden' ? 0.55 : 1}>
                    <Table.Td>
                      <Text size="sm">{row.cellId}</Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">
                        {row.kind === 'measurement' ? 'Замер' : 'Событие ошибки'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge size="sm" variant="light" color={row.status === 'hidden' ? 'red' : 'green'}>
                        {row.status === 'hidden' ? 'Скрыта' : 'Видна'}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {row.authorKind === 'guest' ? 'гость' : 'участник'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm" c="dimmed">
                        {row.kind === 'measurement'
                          ? `↓ ${row.downloadMbps?.toFixed(1) ?? '—'} · ↑ ${row.uploadMbps?.toFixed(1) ?? '—'} · ${row.rttMs ?? '—'} мс`
                          : 'сбой теста'}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Group gap="xs" wrap="nowrap">
                        {row.status === 'active' ? (
                          <Button
                            size="compact-xs"
                            variant="light"
                            color="red"
                            disabled={!reasonCode || moderate.isPending}
                            onClick={() => runModerate(row.id, 'hide')}
                          >
                            Скрыть
                          </Button>
                        ) : (
                          <Button
                            size="compact-xs"
                            variant="light"
                            color="green"
                            disabled={!reasonCode || moderate.isPending}
                            onClick={() => runModerate(row.id, 'restore')}
                          >
                            Восстановить
                          </Button>
                        )}
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            {rowsQuery.data.length === 0 && (
              <Text size="sm" c="dimmed" mt="xs">
                Записей нет.
              </Text>
            )}
          </Card>

          <Card withBorder radius="md" padding="sm">
            <Text fw={600} mb="xs">
              Журнал решений
            </Text>
            {(journalQuery.data ?? []).length === 0 ? (
              <Text size="sm" c="dimmed">
                Решений пока не было.
              </Text>
            ) : (
              <Stack gap={4}>
                {(journalQuery.data ?? []).map((entry) => (
                  <Text key={entry.id} size="sm">
                    {new Date(entry.createdAt).toLocaleString('ru-RU')} —{' '}
                    {entry.action === 'hide' ? 'скрыта' : 'восстановлена'} запись{' '}
                    <b>{entry.observationId.slice(0, 8)}...</b>, причина:{' '}
                    <b>{entry.reasonLabel}</b>
                  </Text>
                ))}
              </Stack>
            )}
          </Card>

          <div>
            <Link to="/">← К карте</Link>
          </div>
        </>
      )}
    </Stack>
  );
}
