import type { FortuneSettings } from './model.mjs';
import type { FortunePhrase } from './phrases.mjs';
export const FORTUNE_OPEN_MS: number;
export const FORTUNE_READ_MS: number;
export interface FortuneQueueState {
  type: 'fortune-state';
  active: {
    id: string;
    user: string;
    phrase: FortunePhrase;
    phase: 'opening' | 'revealed';
    remainingMs: number;
    deadline: number;
  } | null;
  pending: number;
  paused: boolean;
}
export class FortuneQueue {
  constructor(options?: {
    now?: () => number;
    timers?: { setTimeout: typeof setTimeout; clearTimeout: typeof clearTimeout };
    id?: () => string;
  });
  readonly enabled: boolean;
  readonly state: FortuneQueueState;
  subscribe(listener: (state: FortuneQueueState) => void): () => void;
  configure(settings: FortuneSettings, revision?: number): void;
  enqueue(gift: {
    giftId: string;
    name: string;
    user: string;
    id: string;
    count: number;
  }): boolean;
  simulate(user: string, count?: number): void;
  retain(): () => void;
  clear(): void;
}
