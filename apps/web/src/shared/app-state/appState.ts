/**
 * Единое состояние приложения (роль + версия данных) для обоих режимов.
 * demo — обёртка над DemoStore; http — состояние из /auth/me сервера,
 * версия наращивается после мутаций (без живого DemoStore подписки всё
 * равно срабатывают на перезапросы страниц).
 */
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

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

async function refreshRole(): Promise<void> {
  try {
    const res = await fetch(`${api.url}/auth/me`, { credentials: 'include' });
    httpRole = res.ok ? ((await res.json()).role === 'admin' ? 'admin' : 'member') : 'guest';
  } catch {
    httpRole = 'guest';
  }
  meFetched = true;
  emit();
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
    return api.mode === 'http'
      ? { role: httpRole, snapshotVersion: httpVersion }
      : { role: demoStore.role, snapshotVersion: demoStore.snapshotVersion };
  },

  /** Роль: demo — локально; http — dev-вход/logout на сервере. */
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

  /** Уведомить подписчиков об изменении данных (http-режим). */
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
