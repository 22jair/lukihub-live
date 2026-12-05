const assert = require('node:assert/strict');
const test = require('node:test');
const sharp = require('sharp');
const { createModuleLoader } = require('./load-typescript.cjs');

const origin = 'http://localhost:3000';
const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const other = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function setup() {
  const assets = new Map();
  let settings;
  const repo = {
    TREE_PHOTO_BUCKET: 'live-tree-photos',
    getSavedTree: async () => settings,
    signTreePhotos: async (_, tree) =>
      Object.fromEntries(
        model
          .treePhotoPaths(tree)
          .filter((path) => assets.has(path))
          .map((path) => [path, origin + '/' + path]),
      ),
    saveTreeSettings: async (_, userId, tree) => {
      assert.equal(userId, owner);
      settings = tree;
    },
  };
  const { load } = createModuleLoader(
    { Request, Response, File, FormData, Buffer },
    {
      'server-only': {},
      '../../../features/auth/config': { getAppOrigin: () => origin },
      '../../../features/auth/server': {
        createServerAuthClient: async () => ({
          storage: {
            from: (bucket) => {
              assert.equal(bucket, 'live-tree-photos');
              return {
                upload: async (path, bytes) => {
                  assets.set(path, bytes);
                  return { error: null };
                },
              };
            },
          },
        }),
      },
      '../../../features/live/lifecycle': {
        getLiveAccess: async () => ({ status: 'active', user: { id: owner } }),
      },
      '../../../features/community-tree/repository': repo,
    },
  );
  const model = load('../src/features/community-tree/model.ts');
  settings = structuredClone(model.initialTreeSettings);
  const { POST } = load('../src/app/api/tree-settings/route.ts');

  return {
    assets,
    get settings() {
      return settings;
    },
    async save(next, photo, requestOrigin = origin, slot = next.rows[0][0].id) {
      const form = new FormData();
      form.set('settings', JSON.stringify(next));
      if (photo) form.set('photo-' + slot, new Blob([photo]), 'foto.png');
      return POST(
        new Request(origin + '/api/tree-settings', {
          method: 'POST',
          body: form,
          headers: { origin: requestOrigin },
        }),
      );
    },
  };
}

test('Guardar árbol recorta y convierte la foto, conservando la referencia al editar el color', async () => {
  const db = setup();
  const image = await sharp({
    create: { width: 1100, height: 700, channels: 3, background: '#008a50' },
  })
    .png()
    .toBuffer();
  const response = await db.save(db.settings, image);
  assert.equal(response.status, 200);
  const saved = await response.json();
  const path = saved.settings.rows[0][0].photo;
  assert.match(path, new RegExp('^' + owner + '/[0-9a-f]{64}\\.webp$'));
  assert.equal(saved.photoUrls[path], origin + '/' + path);
  const metadata = await sharp(db.assets.get(path)).metadata();
  assert.deepEqual(
    [metadata.format, metadata.width, metadata.height],
    ['webp', 256, 256],
  );
  assert.ok(db.assets.get(path).length <= 65_536);
  const updated = await db.save({ ...saved.settings, treeColor: '#003300' });
  assert.equal(updated.status, 200);
  assert.equal(db.settings.rows[0][0].photo, path);
  assert.equal(db.assets.size, 1);
});

test('La estrella admite guardar, publicar y quitar una foto opcional', async () => {
  const db = setup();
  const { starPhoto, ...legacy } = db.settings;
  assert.equal(starPhoto, null);
  assert.equal((await db.save(legacy)).status, 200);
  assert.equal(db.settings.starPhoto, null);

  const photo = await sharp({
    create: { width: 24, height: 24, channels: 3, background: '#0a80ff' },
  })
    .png()
    .toBuffer();
  const response = await db.save(db.settings, photo, origin, 'star');
  assert.equal(response.status, 200);
  const { settings, photoUrls } = await response.json();
  const path = settings.starPhoto;
  assert.match(path, new RegExp('^' + owner + '/[0-9a-f]{64}\\.webp$'));
  assert.equal(photoUrls[path], origin + '/' + path);
  assert.equal((await db.save(settings)).status, 200);
  assert.equal(db.assets.size, 1);

  const { photoUrls: clearedUrls } = await (
    await db.save({ ...settings, starPhoto: null })
  ).json();
  assert.equal(db.settings.starPhoto, null);
  assert.deepEqual(clearedUrls, {});
  assert.equal(
    (await db.save({ ...settings, starPhoto: path.replace(owner, other) })).status,
    400,
  );
});

test('Guardar árbol rechaza filas excedidas, fotos de otra cuenta y archivos inválidos', async () => {
  const db = setup();
  const next = structuredClone(db.settings);
  next.rows[0].push({
    id: '00000000-0000-4000-8000-000000000099',
    name: 'Extra',
    photo: null,
  });
  assert.equal((await db.save(next)).status, 400);
  next.rows[0].pop();
  next.rows[0][0].photo = other + '/' + 'a'.repeat(64) + '.webp';
  assert.equal((await db.save(next)).status, 400);
  next.rows[0][0].photo = null;
  assert.equal((await db.save(next, Buffer.from('not an image'))).status, 400);
  assert.equal((await db.save(next, undefined, 'https://example.com')).status, 403);
  assert.equal(db.assets.size, 0);
});
