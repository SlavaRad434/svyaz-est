export interface PendingDelivery {
    id: string;
    input: unknown;
  attemptToken: string;
  idempotencyKey: string;
  enqueuedAt: string;
  attempts: number;
  lastError: string | null;
}

export interface QueueStorageAdapter {
  read(): string | null;
  write(value: string): void;
}

export class LocalStorageAdapter implements QueueStorageAdapter {
  constructor(private readonly key = 'svyaz-est:queue:v1') {}

  read(): string | null {
    try {
      return window.localStorage.getItem(this.key);
    } catch {

      return null;
    }
  }

  write(value: string): void {
    try {
      window.localStorage.setItem(this.key, value);
    } catch {
      /* запись невозможна — очередь остаётся только в памяти сеанса */
    }
  }
}

export class InMemoryAdapter implements QueueStorageAdapter {
  private value: string | null = null;

  read(): string | null {
    return this.value;
  }

  write(value: string): void {
    this.value = value;
  }
}

const STORAGE_KEY = 'svyaz-est:queue:v1';

export class PendingQueue {
  private items: PendingDelivery[] = [];
  private readonly adapter: QueueStorageAdapter;
    private readonly listeners = new Set<() => void>();
  private version = 0;

  constructor(adapter?: QueueStorageAdapter) {
    this.adapter = adapter ?? new LocalStorageAdapter(STORAGE_KEY);
    this.items = this.load();
  }

    subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get snapshotVersion(): number {
    return this.version;
  }

  private emit(): void {
    this.version += 1;
    for (const listener of this.listeners) {
      listener();
    }
  }

  private load(): PendingDelivery[] {
    const raw = this.adapter.read();
    if (!raw) {
      return [];
    }
    try {
      const parsed = JSON.parse(raw) as PendingDelivery[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {

      return [];
    }
  }

  private persist(): void {
    this.adapter.write(JSON.stringify(this.items));
    this.emit();
  }

  list(): readonly PendingDelivery[] {
    return this.items;
  }

    enqueue(entry: Omit<PendingDelivery, 'id' | 'attempts' | 'lastError'>): PendingDelivery {
    const item: PendingDelivery = {
      ...entry,
      id: crypto.randomUUID(),
      attempts: 0,
      lastError: null,
    };
    this.items = [...this.items, item];
    this.persist();
    return item;
  }

  remove(id: string): void {
    this.items = this.items.filter((item) => item.id !== id);
    this.persist();
  }

    async deliverAll(
    deliver: (input: unknown, attemptToken: string, idempotencyKey: string) => Promise<void>,
  ): Promise<number> {
    let delivered = 0;
    for (const item of [...this.items]) {
      try {
        await deliver(item.input, item.attemptToken, item.idempotencyKey);
        this.remove(item.id);
        delivered += 1;
      } catch (cause) {
        this.markFailed(item.id, cause instanceof Error ? cause.message : String(cause));
      }
    }
    return delivered;
  }

  markFailed(id: string, error: string): void {
    this.items = this.items.map((item) =>
      item.id === id ? { ...item, attempts: item.attempts + 1, lastError: error } : item,
    );
    this.persist();
  }
}

export const pendingQueue = new PendingQueue();
