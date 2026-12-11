import { synthesizeVoice } from './synthesis';
import type { ChatVoice } from '../../../public/shared/chat-voices.mjs';

const maxPendingPerLive = 50;
const maxCancelledKeys = 1024;

type QueueTask = () => Promise<void>;
type LiveQueue = {
  active: boolean;
  closed: boolean;
  pending: Array<{ task: QueueTask; reject: (error: unknown) => void }>;
  activeController?: AbortController;
};

const queues = new Map<string, LiveQueue>();
const cancelledKeys = new Set<string>();

export function liveVoiceQueueKey(sessionId: string, attemptId: string) {
  return `${sessionId}:${attemptId}`;
}

export class VoiceQueueFullError extends Error {
  constructor() {
    super('Voice synthesis queue is full');
  }
}

export class VoiceQueueCancelledError extends Error {
  constructor() {
    super('Live ended before voice synthesis');
  }
}

async function drain(key: string, queue: LiveQueue) {
  if (queue.active) return;
  queue.active = true;
  try {
    while (queue.pending.length) {
      const entry = queue.pending.shift();
      if (!entry) continue;
      try {
        await entry.task();
      } catch {
        // The request awaiting this task receives the error through its promise.
      }
    }
  } finally {
    queue.active = false;
    if (!queue.pending.length) queues.delete(key);
  }
}

export function cancelVoiceSynthesis(key: string) {
  cancelledKeys.add(key);
  if (cancelledKeys.size > maxCancelledKeys) {
    const oldest = cancelledKeys.values().next().value;
    if (oldest) cancelledKeys.delete(oldest);
  }
  const queue = queues.get(key);
  if (!queue) return;
  queue.closed = true;
  queue.activeController?.abort();
  for (const entry of queue.pending) entry.reject(new VoiceQueueCancelledError());
  queue.pending = [];
  if (!queue.active) queues.delete(key);
}

export function resumeVoiceSynthesis(key: string) {
  cancelledKeys.delete(key);
}

export function enqueueVoiceSynthesis(
  key: string,
  text: string,
  voice: ChatVoice,
  signal: AbortSignal,
  trace: { flow: 'live' | 'manual-source' | 'panel'; traceId: string },
) {
  if (cancelledKeys.has(key)) throw new VoiceQueueCancelledError();
  let queue = queues.get(key);
  if (!queue) {
    queue = { active: false, closed: false, pending: [] };
    queues.set(key, queue);
  }
  if (queue.closed) throw new VoiceQueueCancelledError();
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
  const controller = new AbortController();
  queue.pending.push({
    reject,
    task: async () => {
      queue.activeController = controller;
      try {
        resolve(
          await synthesizeVoice(
            text,
            voice,
            AbortSignal.any([signal, controller.signal]),
            trace,
          ),
        );
      } catch (error) {
        reject(error);
      } finally {
        queue.activeController = undefined;
      }
    },
  });
  void drain(key, queue);
  return result;
}
