const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { renderToStaticMarkup } = require('react-dom/server');
const { createModuleLoader } = require('./load-typescript.cjs');

const { filterGifts, defaultGiftFilters } = createModuleLoader().load(
  '../src/features/gifts/model.ts',
);
const gifts = [
  {
    id: '10',
    name: 'Rosa',
    coins: 1,
    image: '/gifts/rose.webp',
    global: true,
    regions: ['US'],
  },
  {
    id: '20',
    name: 'Corazón',
    coins: 10,
    image: '/gifts/heart.webp',
    global: false,
    regions: ['PE'],
  },
  {
    id: '30',
    name: 'León',
    coins: 1000,
    image: '/gifts/lion.webp',
    global: false,
    regions: ['MX'],
  },
];
const search = (filters) =>
  Array.from(
    filterGifts(gifts, { ...defaultGiftFilters, ...filters }),
    (gift) => gift.id,
  );

test('busca por nombre sin acentos o ID y combina país, globales y rango inclusivo', () => {
  assert.deepEqual(search({ query: '  corazon  ' }), ['20']);
  assert.deepEqual(search({ query: '30' }), ['30']);
  assert.deepEqual(search({ region: 'PE' }), ['10', '20']);
  assert.deepEqual(search({ region: 'global' }), ['10']);
  assert.deepEqual(search({ region: 'PE', minCoins: '10', maxCoins: '10' }), ['20']);
  assert.deepEqual(search({ minCoins: '11', maxCoins: '9' }), []);
  assert.deepEqual(search({ query: 'inexistente' }), []);
});

test('ordena por valor o nombre sin modificar los datos originales', () => {
  assert.deepEqual(search({ sort: 'coins-desc' }), ['30', '20', '10']);
  assert.deepEqual(search({ sort: 'name' }), ['20', '30', '10']);
  assert.deepEqual(
    gifts.map((gift) => gift.id),
    ['10', '20', '30'],
  );
});

test('el catálogo migrado conserva IDs únicos y cada imagen existe en nuestro servidor', () => {
  const catalog = require('../src/features/gifts/data/catalog.json');
  assert.ok(catalog.gifts.length >= 2198);
  assert.equal(new Set(catalog.gifts.map((gift) => gift.id)).size, catalog.gifts.length);
  assert.doesNotMatch(JSON.stringify(catalog), /https?:\/\/|lightstream/);
  for (const gift of catalog.gifts) {
    assert.match(gift.image, /^\/gifts\/[a-f0-9]{64}\.webp$/);
    const file = path.join(__dirname, '../public', gift.image);
    assert.ok(fs.existsSync(file), `Falta la imagen de ${gift.id}`);
    assert.ok(fs.statSync(file).size > 0, `Imagen vacía de ${gift.id}`);
    assert.ok(Number.isSafeInteger(gift.coins) && gift.coins >= 0);
  }
});

test('la página exige acceso al estudio y muestra solo 48 regalos por página, sin red externa', async () => {
  const destinations = [];
  let externalCalls = 0;
  const { load } = createModuleLoader(
    {
      fetch: () => {
        externalCalls++;
        throw new Error('No debe consultar fuentes externas');
      },
    },
    {
      '../../../features/studio/access': {
        getStudioAccess: async (destination) => destinations.push(destination),
      },
    },
  );
  const html = renderToStaticMarkup(
    await load('../src/app/panel/regalos/page.tsx').default(),
  );
  assert.deepEqual(destinations, ['/panel/regalos']);
  assert.equal(externalCalls, 0);
  assert.equal((html.match(/<li\b/g) || []).length, 48);
  assert.match(html, /Nombre o ID del regalo/);
  assert.match(html, /Copiar ID/);
  assert.match(html, /download="\d+\.webp"/);
  assert.doesNotMatch(html, /lightstream|https?:\/\//);
  assert.match(html, /Página 1 de /);

  const routes = load('../src/features/studio/routes.ts');
  assert.equal(routes.studioDestination('/panel/regalos'), '/panel/regalos');
});

test('el importador valida los datos y elimina URLs externas del catálogo final', async () => {
  const { prepareGifts } = await import('../../scripts/import-gifts.mjs');
  const entry = {
    id: '1',
    giftName: ' Rosa ',
    diamondCount: 1,
    isGlobalGift: true,
    regions: ['PE', 'PE'],
    pictureUrl: 'https://example.test/rose.webp',
  };
  const [{ gift }] = prepareGifts([entry]);
  assert.equal(gift.name, 'Rosa');
  assert.deepEqual(gift.regions, ['PE']);
  assert.match(gift.image, /^\/gifts\/[a-f0-9]{64}\.webp$/);
  assert.throws(() => prepareGifts([entry, entry]), /duplicado/);
  assert.throws(() => prepareGifts([{ ...entry, diamondCount: -1 }]), /inválidos/);
  assert.throws(
    () => prepareGifts([{ ...entry, pictureUrl: 'file:///secret' }]),
    /HTTPS/,
  );
  assert.throws(() => prepareGifts([{ ...entry, regions: ['peru'] }]), /inválidos/);
  assert.throws(() => prepareGifts([]), /lista/);
});
