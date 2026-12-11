import type { CategoryId } from './model.mjs';
export interface FortunePhrase {
  readonly id: string;
  readonly category: CategoryId;
  readonly text: string;
}
export const phrases: readonly FortunePhrase[];
