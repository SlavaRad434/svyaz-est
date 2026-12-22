import { demoStore, type DemoRole } from '@/shared/api/gateway';
import { api } from '@/shared/api/api';

export interface AppStateSnapshot {
  role: DemoRole;
  snapshotVersion: number;
}

type Listener = () => void;

const listeners = new Set<Listener>();
let httpRole: DemoRole = 'guest';
let httpVersion = 0;
let meFetched = false;
let snapshotCache: AppStateSnapshot = { role: 'guest', snapshotVersion: 0 };

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

async function refreshRole(): Promise<void> {
  try {
    const me = await api.get<{ role: string }>('/auth/me');
    httpRole = isAdminRole(me.role) ? 'admin' : 'member';
  } catch {
    httpRole = 'guest';
  }
  meFetched = true;
  emit();
}

function isAdminRole(role: string): boolean {
  return role === 'admin';
}

export const appState = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    if (api.mode === 'http' && !meFetched) {
      void refreshRole();
    }
    return () => {
      listeners.delete(listener);
    };
  },

  getSnapshot(): AppStateSnapshot {
    // useSyncExternalStore требует стабильную ссылку: пересоздаём объект только при смене роли/версии.
    const role = api.mode === 'http' ? httpRole : demoStore.role;
    const version = api.mode === 'http' ? httpVersion : demoStore.snapshotVersion;
    if (snapshotCache.role !== role || snapshotCache.snapshotVersion !== version) {
      snapshotCache = { role, snapshotVersion: version };
    }
    return snapshotCache;
  },

    setRole(role: DemoRole): void {
    if (api.mode === 'demo') {
      demoStore.setRole(role);
      return;
    }
    const promise =
      role === 'guest'
        ? api.post('/auth/logout')
        : api.post('/auth/dev-login', { role: role === 'admin' ? 'admin' : 'member' });
    void promise.then(() => {
      meFetched = false;
      return refreshRole();
    });
  },

    bump(): void {
    if (api.mode === 'http') {
      httpVersion += 1;
      emit();
    }
  },

  get role(): DemoRole {
    return api.mode === 'http' ? httpRole : demoStore.role;
  },
};
