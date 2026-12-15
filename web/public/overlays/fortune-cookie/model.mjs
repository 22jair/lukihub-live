export const categories = Object.freeze([
  { id: 'amor', label: 'Amor', icon: '♥' },
  { id: 'navidad', label: 'Navidad', icon: '✦' },
  { id: 'humor', label: 'Humor', icon: '☺' },
  { id: 'suerte', label: 'Buena suerte', icon: '☘' },
  { id: 'motivacion', label: 'Motivación', icon: '☀' },
  { id: 'amistad', label: 'Amistad', icon: '❀' },
]);

export const defaultFortuneSettings = Object.freeze({
  theme: 'classic',
  background: 'theme',
  gift: null,
  categories: Object.freeze(categories.map(({ id }) => id)),
});

export function parseFortuneGift(value) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    typeof value.id !== 'string' ||
    !/^[0-9]{1,20}$/.test(value.id) ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    value.name.length > 80 ||
    /[\u0000-\u001f\u007f]/.test(value.name)
  )
    return null;
  return { id: value.id, name: value.name.trim() };
}

export function parseFortuneSettings(value) {
  const background = value?.background === undefined ? 'theme' : value.background;
  const gift = value?.gift == null ? null : parseFortuneGift(value.gift);
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    !['classic', 'christmas'].includes(value.theme) ||
    (value.gift != null && !gift) ||
    (!['theme', 'transparent'].includes(background) &&
      (typeof background !== 'string' || !/^#[a-f0-9]{6}$/i.test(background))) ||
    !Array.isArray(value.categories) ||
    value.categories.length < 1 ||
    value.categories.length > categories.length ||
    new Set(value.categories).size !== value.categories.length ||
    value.categories.some((id) => !categories.some((category) => category.id === id))
  )
    return null;
  return {
    theme: value.theme,
    background,
    gift,
    categories: categories
      .filter(({ id }) => value.categories.includes(id))
      .map(({ id }) => id),
  };
}

export function fortuneCardBackground(background) {
  if (background === 'theme') return undefined;
  if (background === 'transparent') return background;
  const edge = [1, 3, 5].map((offset) =>
    Math.round(Number.parseInt(background.slice(offset, offset + 2), 16) * 0.65),
  );
  return `radial-gradient(ellipse at 50% 38%, ${background}, rgb(${edge.join(', ')}) 75%)`;
}
