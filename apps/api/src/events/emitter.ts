import { Queue } from 'bullmq';
import { getRedis } from '../lib/redis';

let eventQueue: Queue;

export function getEventQueue(): Queue {
  if (!eventQueue) {
    eventQueue = new Queue('kollectiq-events', { connection: getRedis() });
  }
  return eventQueue;
}

export async function emitEvent(type: string, data: Record<string, any>): Promise<void> {
  const queue = getEventQueue();
  await queue.add(type, { type, data, ts: new Date().toISOString() }, {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500 },
  });
  console.log(`[EVENT] Emitted: ${type}`, data);
}
