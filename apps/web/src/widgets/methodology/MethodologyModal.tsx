import { ReactNode, useCallback, useState } from 'react';
import {
  Button,
  Card,
  Group,
  List,
  Modal,
  ScrollArea,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { DEFAULT_METHODOLOGY } from '@svyaz-est/domain';
import { STATUS_COLORS, STATUS_LABELS } from '@/shared/labels/labels';
import type { CellStatus } from '@svyaz-est/contracts';
import { WeightDecaySvg } from './WeightDecaySvg';
import { GridColorsSvg } from './GridColorsSvg';

function StepCard({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <Card withBorder radius="md" shadow="xs" p="sm">
      <Group align="flex-start" wrap="nowrap" gap="sm">
        <span
          style={{
            flex: '0 0 auto',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            borderRadius: '50%',
            background: '#1f5fd0',
            color: '#fff',
            fontWeight: 700,
            fontSize: 14,
          }}
        >
          {n}
        </span>
        <Stack gap={4}>
          <Text fw={600} size="sm">
            {title}
          </Text>
          <Text size="sm" c="dimmed">
            {children}
          </Text>
        </Stack>
      </Group>
    </Card>
  );
}

export function MethodologyModal() {
  const [opened, setOpened] = useState(false);
  const open = useCallback(() => setOpened(true), []);
  const close = useCallback(() => setOpened(false), []);
  const config = DEFAULT_METHODOLOGY;

  return (
    <>
      <Button variant="light" size="compact-md" className="tap-target" onClick={open}>
        Как рассчитывается связь
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        title={<Title order={3}>Как рассчитывается связь</Title>}
        size="lg"
        centered
      >
        <ScrollArea.Autosize mah="70vh" type="scroll">
          <Stack gap="md">
            <Text size="sm" c="dimmed">
              Оценка каждой ячейки карты считается на сервере из анонимных замеров
              пользователей. Полный порядок — по шагам:
            </Text>

            <Stack gap="xs">
              <StepCard n={1} title="Фильтр по условиям">
                В группу попадают только записи выбранного оператора, типа сети и условий.
                Группы не смешиваются.
              </StepCard>
              <StepCard n={2} title="Честные метаданные">
                Для мобильного рейтинга нужны подтверждённый мобильный транспорт, известный
                оператор и отсутствие обнаруженного VPN. Записи с неизвестными метаданными
                исключаются с указанием причины.
              </StepCard>
              <StepCard n={3} title="Один вклад от автора в сутки">
                Один автор — один учитываемый замер в сутки (последний). Гостевые замеры
                участвуют в цвете наравне с остальными; один итог на гостевую попытку.
              </StepCard>
              <StepCard n={4} title="Свежесть важнее количества">
                Окно учёта — {config.windowDays} дней. Вес замера 2
                <sup>-возраст/{config.halfLifeDays}</sup>: вчерашний тест влияет сильнее,
                чем месячной давности.
              </StepCard>
              <StepCard n={5} title="Достаточность данных">
                Нужно не менее {config.minSamples} замеров из разных тестовых сессий минимум
                за {config.minDates} даты — иначе ячейка остаётся серой.
              </StepCard>
              <StepCard n={6} title="Цвет по доле прошедших профиль">
                Считается взвешенная доля замеров, прошедших профиль задачи: зелёный от{' '}
                {Math.round(config.greenShare * 100)}%, жёлтый от{' '}
                {Math.round(config.yellowShare * 100)}%, красный ниже. События ошибок
                учитываются отдельным счётчиком и не превращаются в нулевые скорости.
              </StepCard>
            </Stack>

            <WeightDecaySvg />
            <GridColorsSvg />

            <Card withBorder radius="md" p="sm">
              <Text fw={600} mb="xs" size="sm">
                Профили задач
              </Text>
              <Table>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Профиль</Table.Th>
                    <Table.Th>Загрузка</Table.Th>
                    <Table.Th>Отдача</Table.Th>
                    <Table.Th>Задержка</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {Object.values(config.profiles).map((profile) => (
                    <Table.Tr key={profile.name}>
                      <Table.Td>{profile.name}</Table.Td>
                      <Table.Td>≥ {profile.minDownloadMbps} Мбит/с</Table.Td>
                      <Table.Td>≥ {profile.minUploadMbps} Мбит/с</Table.Td>
                      <Table.Td>≤ {profile.maxRttMs} мс</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Card>

            <Card withBorder radius="md" p="sm">
              <Text fw={600} mb="xs" size="sm">
                Цвета статусов
              </Text>
              <List spacing={4} listStyleType="none" center>
                {(['green', 'yellow', 'red', 'insufficient_data'] as CellStatus[]).map(
                  (status) => (
                    <List.Item
                      key={status}
                      icon={
                        <span
                          style={{
                            display: 'inline-block',
                            width: 12,
                            height: 12,
                            borderRadius: 2,
                            background: STATUS_COLORS[status],
                          }}
                        />
                      }
                    >
                      {STATUS_LABELS[status]}
                    </List.Item>
                  ),
                )}
              </List>
            </Card>

            <Text size="xs" c="dimmed">
              Версия методики: {config.methodologyVersion}. Красный статус не означает
              доказанное отсутствие сети — только низкую долю прошедших профиль замеров.
            </Text>
          </Stack>
        </ScrollArea.Autosize>
      </Modal>
    </>
  );
}
