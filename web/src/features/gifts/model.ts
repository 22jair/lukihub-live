export type Gift = {
  id: string;
  name: string;
  coins: number;
  image: string;
  global: boolean;
};

export type GiftFilters = {
  query: string;
  minCoins: string;
  maxCoins: string;
  sort: 'coins-asc' | 'coins-desc' | 'name';
};

export const defaultGiftFilters: GiftFilters = {
  query: '',
  minCoins: '',
  maxCoins: '',
  sort: 'coins-asc',
};

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

function searchable(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es');
}

export function filterGifts(gifts: Gift[], filters: GiftFilters) {
  const query = searchable(filters.query.trim());
  const min = filters.minCoins === '' ? 0 : Number(filters.minCoins);
  const max = filters.maxCoins === '' ? Infinity : Number(filters.maxCoins);
  return gifts
    .filter(
      (gift) =>
        gift.global &&
        (!query || searchable(gift.name).includes(query) || gift.id.includes(query)) &&
        gift.coins >= min &&
        gift.coins <= max,
    )
    .sort((a, b) => {
      if (filters.sort === 'name')
        return collator.compare(a.name, b.name) || Number(a.id) - Number(b.id);
      const difference =
        filters.sort === 'coins-desc' ? b.coins - a.coins : a.coins - b.coins;
      return (
        difference || collator.compare(a.name, b.name) || Number(a.id) - Number(b.id)
      );
    });
}
