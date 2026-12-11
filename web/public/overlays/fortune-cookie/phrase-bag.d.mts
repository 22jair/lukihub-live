import type { CategoryId } from './model.mjs';
import type { FortunePhrase } from './phrases.mjs';
export function createPhraseBag(random?: () => number): {
  next(selected: readonly CategoryId[]): FortunePhrase | null;
};
