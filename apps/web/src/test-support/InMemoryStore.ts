import type { EvaluationObservation } from '@svyaz-est/domain';
import type { DeletionEventEntry, ModerationActionEntry } from '@svyaz-est/contracts';

export type DemoRole = 'guest' | 'member' | 'admin';

export const DEMO_MEMBER_ID = '00000000-0000-4000-8000-00000000mem1'.slice(0, 36);

export class InMemoryStore {
  private observations: EvaluationObservation[] = [];
  private listeners = new Set<() => void>();
  private roleValue: DemoRole = 'guest';
  private version = 0;
    private moderationActions: ModerationActionEntry[] = [];
    private deletionEvents: DeletionEventEntry[] = [];

  constructor() {
    this.reset();
  }

  reset(): void {
    this.observations = [];
    this.moderationActions = [];
    this.version += 1;
    this.emit();
  }

  get role(): DemoRole {
    return this.roleValue;
  }

  setRole(role: DemoRole): void {
    this.roleValue = role;
    this.emit();
  }

    get currentAuthorId(): string | null {
    return this.roleValue === 'guest' ? null : DEMO_MEMBER_ID;
  }

  get snapshotVersion(): number {
    return this.version;
  }

  list(): readonly EvaluationObservation[] {
    return this.observations;
  }

  add(observation: EvaluationObservation): void {
    this.observations = [...this.observations, observation];
    this.version += 1;
    this.emit();
  }

    addAll(observations: readonly EvaluationObservation[]): void {
    if (observations.length === 0) {
      return;
    }
    this.observations = [...this.observations, ...observations];
    this.version += 1;
    this.emit();
  }

    setStatus(id: string, status: 'active' | 'hidden'): boolean {
    const index = this.observations.findIndex((o) => o.id === id);
    if (index === -1) {
      return false;
    }
    const next = [...this.observations];
    next[index] = { ...next[index]!, status };
    this.observations = next;
    this.version += 1;
    this.emit();
    return true;
  }

    moderate(
    observationId: string,
    action: 'hide' | 'restore',
    reasonCode: string,
    reasonLabel: string,
  ): boolean {
    const target = this.observations.find((o) => o.id === observationId);
    if (!target) {
      return false;
    }
    const status = action === 'hide' ? 'hidden' : 'active';
    if (!this.setStatus(observationId, status)) {
      return false;
    }
    this.moderationActions = [
      ...this.moderationActions,
      {
        id: crypto.randomUUID(),
        observationId,
        moderatorId: DEMO_MEMBER_ID,
        action,
        reasonCode,
        reasonLabel,
        createdAt: new Date().toISOString(),
      },
    ];
    this.version += 1;
    this.emit();
    return true;
  }

    listModerationActions(): readonly ModerationActionEntry[] {
    return this.moderationActions;
  }

    removeObservation(observationId: string, requesterId: string | null): boolean {
    const target = this.observations.find((o) => o.id === observationId);
    if (!target || target.authorId === null || target.authorId !== requesterId) {
      return false;
    }
    this.observations = this.observations.filter((o) => o.id !== observationId);
    this.deletionEvents = [
      ...this.deletionEvents,
      {
        id: crypto.randomUUID(),
        targetType: 'observation',
        targetId: observationId as DeletionEventEntry['targetId'],
        requestedAt: new Date().toISOString(),
      },
    ];
    this.version += 1;
    this.emit();
    return true;
  }

    deleteAccount(accountId: string): number {
    const own = this.observations.filter((o) => o.authorId === accountId);
    this.observations = this.observations.filter((o) => o.authorId !== accountId);
    this.deletionEvents = [
      ...this.deletionEvents,
      {
        id: crypto.randomUUID(),
        targetType: 'account',
        targetId: accountId as DeletionEventEntry['targetId'],
        requestedAt: new Date().toISOString(),
      },
    ];
    this.roleValue = 'guest';
    this.version += 1;
    this.emit();
    return own.length;
  }

    listDeletionEvents(): readonly DeletionEventEntry[] {
    return this.deletionEvents;
  }

    simulateHistoricalGuests(cellId: string, count: number, daysAgo: number, now: Date): void {
    for (let i = 0; i < count; i += 1) {
      const suffix = `${Date.now()}-${i}-${daysAgo}`;
      this.add({
        id: `00000000-0000-4000-8000-h${suffix}`.slice(0, 36),
        kind: 'measurement',
        attemptId: `00000000-0000-4000-8000-a${suffix}`.slice(0, 36),
        testSessionId: `00000000-0000-4000-8000-s${suffix}`.slice(0, 36),
        authorId: null,
        cellId,
        occurredAt: new Date(now.getTime() - daysAgo * 86_400_000 - i * 60_000).toISOString(),
        status: 'active',
        operatorId: 'operator-mts',
        networkType: '4g',
        transport: 'cellular',
        vpn: 'not-detected',
        environment: 'outdoor',
        metrics: { downloadMbps: 22, uploadMbps: 8.5, rttMs: 58 },
      });
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
