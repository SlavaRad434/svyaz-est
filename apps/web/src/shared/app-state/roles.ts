import { useSyncExternalStore } from 'react';
import { appState } from './appState';
import type { DemoRole } from '@/shared/api/demo-store';

export type { DemoRole };

export function isGuest(role: DemoRole): boolean {
  return role === 'guest';
}

export function isMember(role: DemoRole): boolean {
  return role === 'member';
}

export function isAdmin(role: DemoRole): boolean {
  return role === 'admin';
}

/** Роль + утилиты одним хуком: useRole().role, useRole().admin. */
export function useRole() {
  const { role } = useSyncExternalStore(appState.subscribe, appState.getSnapshot);
  return {
    role,
    guest: isGuest(role),
    member: isMember(role),
    admin: isAdmin(role),
  };
}
