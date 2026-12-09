import { synthesizeVoice } from './synthesis';
import type { ChatVoice } from '../../../public/shared/chat-voices.mjs';

const maxPendingPerLive = 50;

type QueueTask = () => Promise<void>;
type LiveQueue = { active: boolean; pending: QueueTask[] };

const queues = new Map<string, LiveQueue>();

export class VoiceQueueFullError extends Error {
  constructor() {
    super('Voice synthesis queue is full');
  }
}

async function drain(key: string, queue: LiveQueue) {
  if (queue.active) return;
  queue.active = true;
  try {
    while (queue.pending.length) {
      const task = queue.pending.shift();
      if (!task) continue;
      try {
        await task();
      } catch {
        // The request awaiting this task receives the error through its promise.
      }
    }
  } finally {
    queue.active = false;
    if (!queue.pending.length) queues.delete(key);
  }
}

export function enqueueVoiceSynthesis(
  key: string,
  text: string,
  voice: ChatVoice,
  signal: AbortSignal,
  trace: { flow: 'live' | 'manual-source' | 'panel'; traceId: string },
) {
  let queue = queues.get(key);
  if (!queue) {
    queue = { active: false, pending: [] };
    queues.set(key, queue);
  }
  if (queue.pending.length >= maxPendingPerLive) {
    console.warn('[chat-voice] synthesis queue full', { key, limit: maxPendingPerLive });
    if (!queue.active) queues.delete(key);
    throw new VoiceQueueFullError();
  }

  let resolve!: (response: Response) => void;
  let reject!: (error: unknown) => void;
  const result = new Promise<Response>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  queue.pending.push(async () => {
    try {
      resolve(await synthesizeVoice(text, voice, signal, trace));
    } catch (error) {
      reject(error);
    }
  });
  void drain(key, queue);
  return result;
}
