import { useEffect } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Box, Button, Group, Title } from '@mantine/core';
import { LoginPage } from '@/pages/login/LoginPage';
import { MapPage } from '@/pages/map/MapPage';
import { ModerationPage } from '@/pages/moderation/ModerationPage';
import { MyObservationsPage } from '@/pages/my-observations/MyObservationsPage';
import { DemoMenu } from '@/widgets/header/DemoMenu';
import { AccountButton } from '@/widgets/header/AccountButton';
import { AdminRoute } from '@/app/AdminRoute';
import { MethodologyModal } from '@/widgets/methodology/MethodologyModal';
import { TestModal } from '@/widgets/test-run/TestModal';
import { useRole } from '@/shared/app-state/roles';
import { flushPendingQueue } from '@/features/test-run/delivery';

export function App() {
  const { admin } = useRole();

  useEffect(() => {

    void flushPendingQueue();
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <header className="app-header">
        <Group gap="xs" wrap="nowrap">
          <Title order={4}>
            <Link to="/" style={{ textDecoration: 'none', color: 'inherit' }}>
              СвязьЕсть
            </Link>
          </Title>
          <DemoMenu />
        </Group>
        <Group className="app-header__actions" gap="sm" wrap="nowrap">
          <TestModal />
          <MethodologyModal />
          {admin && (
            <Button
              component={Link}
              to="/admin"
              variant="light"
              size="compact-md"
              className="tap-target"
            >
              <Box visibleFrom="sm">Модерация</Box>
              <Box hiddenFrom="sm">Мод.</Box>
            </Button>
          )}
          <AccountButton />
        </Group>
      </header>
      <div className="app-content">
        <Routes>
          <Route path="/" element={<MapPage />} />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <ModerationPage />
              </AdminRoute>
            }
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/me" element={<MyObservationsPage />} />
          <Route path="*" element={<MapPage />} />
        </Routes>
      </div>
    </div>
  );
}
