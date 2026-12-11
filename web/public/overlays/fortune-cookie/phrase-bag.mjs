import { categories } from './model.mjs';
import { phrases } from './phrases.mjs';

export function createPhraseBag(random = Math.random) {
  let bag = [];
  let selection = '';
  let previous;

  return {
    next(selected) {
      const allowed = categories
        .filter(({ id }) => selected.includes(id))
        .map(({ id }) => id);
      const key = allowed.join(',');
      if (key !== selection) {
        selection = key;
        bag = [];
      }
      if (allowed.length === 0) return null;
      if (bag.length === 0) {
        bag = phrases.filter((phrase) => allowed.includes(phrase.category));
        for (let i = bag.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [bag[i], bag[j]] = [bag[j], bag[i]];
        }
        if (bag.length > 1 && bag.at(-1).id === previous) {
          [bag[0], bag[bag.length - 1]] = [bag.at(-1), bag[0]];
        }
      }
      const phrase = bag.pop();
      previous = phrase.id;
      return phrase;
    },
  };
}
