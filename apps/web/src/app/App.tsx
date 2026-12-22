import { useEffect } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { Button, Group, Title } from '@mantine/core';
import { LoginPage } from '@/pages/login/LoginPage';
import { MapPage } from '@/pages/map/MapPage';
import { MethodologyPage } from '@/pages/methodology/MethodologyPage';
import { ModerationPage } from '@/pages/moderation/ModerationPage';
import { MyObservationsPage } from '@/pages/my-observations/MyObservationsPage';
import { TestPage } from '@/pages/test/TestPage';
import { DemoMenu } from '@/widgets/header/DemoMenu';
import { AccountButton } from '@/widgets/header/AccountButton';
import { AdminRoute } from '@/app/AdminRoute';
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
          <Button component={Link} to="/test" size="compact-md" className="tap-target">
            Запустить тест
          </Button>
          <Button
            component={Link}
            to="/methodology"
            variant="light"
            size="compact-md"
            className="tap-target"
          >
            Методика
          </Button>
          {admin && (
            <Button
              component={Link}
              to="/admin"
              variant="light"
              size="compact-md"
              className="tap-target"
            >
              Модерация
            </Button>
          )}
          <AccountButton />
        </Group>
      </header>
      <div className="app-content">
        <Routes>
          <Route path="/" element={<MapPage />} />
          <Route path="/methodology" element={<MethodologyPage />} />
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
          <Route path="/test" element={<TestPage />} />
          <Route path="*" element={<MapPage />} />
        </Routes>
      </div>
    </div>
  );
}
