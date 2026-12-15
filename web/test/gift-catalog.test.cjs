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
  },
  {
    id: '20',
    name: 'Corazón',
    coins: 10,
    image: '/gifts/heart.webp',
    global: true,
  },
  {
    id: '30',
    name: 'León',
    coins: 1000,
    image: '/gifts/lion.webp',
    global: true,
  },
];
const search = (filters) =>
  Array.from(
    filterGifts(gifts, { ...defaultGiftFilters, ...filters }),
    (gift) => gift.id,
  );

test('busca regalos globales por nombre sin acentos o ID y rango inclusivo', () => {
  assert.deepEqual(search({ query: '  corazon  ' }), ['20']);
  assert.deepEqual(search({ query: '30' }), ['30']);
  assert.deepEqual(search({ minCoins: '10', maxCoins: '10' }), ['20']);
  assert.deepEqual(search({ minCoins: '11', maxCoins: '9' }), []);
  assert.deepEqual(search({ query: 'inexistente' }), []);
  const regional = { ...gifts[0], id: '40', global: false };
  assert.equal(filterGifts([regional], defaultGiftFilters).length, 0);
});

test('ordena por valor o nombre sin modificar los datos originales', () => {
  assert.deepEqual(search({ sort: 'coins-desc' }), ['30', '20', '10']);
  assert.deepEqual(search({ sort: 'name' }), ['20', '30', '10']);
  assert.deepEqual(
    gifts.map((gift) => gift.id),
    ['10', '20', '30'],
  );
});

test('el catálogo guarda solo globales con IDs únicos y no acumula imágenes sin uso', () => {
  const catalog = require('../src/features/gifts/data/catalog.json');
  assert.equal(catalog.gifts.length, 655);
  assert.equal(new Set(catalog.gifts.map((gift) => gift.id)).size, catalog.gifts.length);
  assert.doesNotMatch(JSON.stringify(catalog), /https?:\/\/|lightstream/);
  for (const gift of catalog.gifts) {
    assert.equal(gift.global, true);
    assert.equal(Object.hasOwn(gift, 'regions'), false);
    assert.match(gift.image, /^\/gifts\/[a-f0-9]{64}\.webp$/);
    const file = path.join(__dirname, '../public', gift.image);
    assert.ok(fs.existsSync(file), `Falta la imagen de ${gift.id}`);
    assert.ok(fs.statSync(file).size > 0, `Imagen vacía de ${gift.id}`);
    assert.ok(Number.isSafeInteger(gift.coins) && gift.coins >= 0);
  }
  const usedImages = [
    ...new Set(catalog.gifts.map((gift) => path.basename(gift.image))),
  ].sort();
  assert.deepEqual(
    fs.readdirSync(path.join(__dirname, '../public/gifts')).sort(),
    usedImages,
  );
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
  assert.match(html, /Regalos globales/);
  assert.doesNotMatch(html, /Todos los países|Solo regalos globales|Ver países/);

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
    pictureUrl: 'https://example.test/rose.webp',
  };
  const [{ gift }] = prepareGifts([entry]);
  assert.equal(gift.name, 'Rosa');
  assert.equal(gift.global, true);
  assert.equal(Object.hasOwn(gift, 'regions'), false);
  assert.match(gift.image, /^\/gifts\/[a-f0-9]{64}\.webp$/);
  assert.throws(() => prepareGifts([entry, entry]), /duplicado/);
  assert.throws(() => prepareGifts([{ ...entry, diamondCount: -1 }]), /inválidos/);
  assert.throws(
    () => prepareGifts([{ ...entry, pictureUrl: 'file:///secret' }]),
    /HTTPS/,
  );
  assert.throws(() => prepareGifts([]), /lista/);
  const regional = {
    ...entry,
    id: '2',
    isGlobalGift: false,
    pictureUrl: 'file:///never-download',
  };
  assert.deepEqual(
    prepareGifts([entry, regional]).map(({ gift }) => gift.id),
    ['1'],
  );
  assert.throws(() => prepareGifts([regional]), /no contiene regalos globales/);
  assert.throws(
    () => prepareGifts([{ ...entry, isGlobalGift: undefined }]),
    /indicar si es global/,
  );
});

test('la limpieza conserva imágenes compartidas y archivos ajenos al catálogo', async () => {
  const os = require('node:os');
  const { removeUnusedGiftImages } = await import('../../scripts/import-gifts.mjs');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gift-images-'));
  const shared = 'a'.repeat(64) + '.webp';
  const unused = 'b'.repeat(64) + '.webp';
  try {
    for (const file of [shared, unused, 'README.md'])
      fs.writeFileSync(path.join(directory, file), 'test');
    const removed = await removeUnusedGiftImages(directory, [
      { image: `/gifts/${shared}` },
      { image: `/gifts/${shared}` },
    ]);
    assert.equal(removed, 1);
    assert.deepEqual(fs.readdirSync(directory).sort(), ['README.md', shared].sort());
  } finally {
    for (const file of fs.readdirSync(directory))
      fs.unlinkSync(path.join(directory, file));
    fs.rmdirSync(directory);
  }
});
