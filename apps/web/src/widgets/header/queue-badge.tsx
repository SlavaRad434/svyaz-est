import { Badge } from '@mantine/core';
import { useSyncExternalStore } from 'react';
import { pendingQueue } from '@/features/test-run/queue';

function useQueueLength(): number {
  return useSyncExternalStore(
    (listener) => pendingQueue.subscribe(listener),
    () => pendingQueue.snapshotVersion,
  );
}

export function QueueBadge() {
  const pending = useQueueLength();
  if (pending <= 0) {
    return null;
  }
  return (
    <Badge variant="light" color="orange" w="100%">
      В очереди доставки: {pending}
    </Badge>
  );
}
