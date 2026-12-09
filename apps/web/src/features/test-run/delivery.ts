import type { ObservationReceipt } from '@svyaz-est/contracts';
import { gateway } from '@/shared/api/gateway';
import { pendingQueue } from './queue';

export async function flushPendingQueue(
  onReceipt?: (receipt: ObservationReceipt) => void,
): Promise<number> {
  return pendingQueue.deliverAll(async (input, attemptToken, idempotencyKey) => {
    const receipt = await gateway.submitObservation(
      input as Parameters<typeof gateway.submitObservation>[0],
      attemptToken,
      idempotencyKey,
    );
    onReceipt?.(receipt);
  });
}
