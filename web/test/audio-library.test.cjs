const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');

function libraryFixture() {
  const state = { active: true, rows: [], uploads: [], signed: [], clients: 0 };
  const client = {
    from(table) {
      assert.equal(table, 'live_audio_assets');
      return {
        select() {
          return this;
        },
        eq(column, value) {
          assert.equal(column, 'user_id');
          assert.equal(value, 'owner');
          return this;
        },
        order(column) {
          return column === 'audio_path'
            ? Promise.resolve({ data: state.rows, error: null })
            : this;
        },
        async insert(row) {
          state.rows.push(row);
          return { error: null };
        },
      };
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, 'live-emote-audio');
        return {
          async upload(path, file) {
            state.uploads.push({ path, file });
            return { error: null };
          },
          async createSignedUrl(path, seconds) {
            state.signed.push({ path, seconds });
            return {
              data: { signedUrl: 'https://example.test/private-clip' },
              error: null,
            };
          },
        };
      },
    },
  };
  const { load } = createModuleLoader(
    { Request, Response, FormData, File, Buffer },
    {
      'server-only': {},
      '../../../features/auth/config': {
        getAppOrigin: () => 'https://live.example.test',
      },
      '../../../features/auth/server': {
        createServerAuthClient: async () => {
          state.clients++;
          return client;
        },
      },
      '../../../features/live/lifecycle': {
        getLiveAccess: async () =>
          state.active
            ? { status: 'active', user: { id: 'owner' } }
            : { status: 'missing' },
      },
    },
  );
  return { state, route: load('../src/app/api/audio-library/route.ts') };
}

function command(action, fields = {}, origin = 'https://live.example.test') {
  const body = new FormData();
  body.set('action', action);
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  return new Request('https://live.example.test/api/audio-library', {
    method: 'POST',
    headers: { origin },
    body,
  });
}

test('Mis audios exige sesión y protege las mutaciones por origen antes de acceder a archivos', async () => {
  const { route, state } = libraryFixture();
  state.active = false;
  assert.equal((await route.GET()).status, 401);
  assert.equal((await route.POST(command('upload'))).status, 401);
  state.active = true;
  assert.equal(
    (await route.POST(command('upload', {}, 'https://foreign.test'))).status,
    403,
  );
  assert.equal(state.clients, 0);
});

test('Mis audios guarda un MP3 y lo devuelve en la biblioteca sin consultar stickers ni el backend', async () => {
  const { route, state } = libraryFixture();
  const clip = new File([new Uint8Array([0x49, 0x44, 0x33, 0])], 'sonido.mp3');
  assert.equal((await route.POST(command('upload', { clip }))).status, 200);
  assert.equal(state.uploads.length, 1);
  assert.match(state.uploads[0].path, /^owner\/[a-f0-9-]+\.mp3$/);
  assert.equal(state.uploads[0].file.type, 'audio/mpeg');
  const response = await route.GET();
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), {
    assets: [{ path: state.uploads[0].path, fileName: 'sonido.mp3' }],
  });
});

test('Mis audios rechaza archivos inválidos y cargas superiores al límite', async () => {
  const { route, state } = libraryFixture();
  for (const clip of [
    new File(['ID3'], 'audio.wav'),
    new File(['no-es-audio'], 'audio.mp3'),
    new File([new Uint8Array(2 * 1024 * 1024 + 10000)], 'grande.mp3'),
  ]) {
    const response = await route.POST(command('upload', { clip }));
    assert.equal(response.status, 400);
  }
  assert.equal(state.uploads.length, 0);
});

test('La escucha firma por tiempo limitado y rechaza archivos de otra cuenta', async () => {
  const { route, state } = libraryFixture();
  assert.equal(
    (await route.POST(command('listen', { path: 'another-owner/audio.mp3' }))).status,
    400,
  );
  assert.equal(state.signed.length, 0);
  const response = await route.POST(command('listen', { path: 'owner/audio.mp3' }));
  assert.equal(response.status, 200);
  assert.deepEqual(state.signed, [{ path: 'owner/audio.mp3', seconds: 45 }]);
});

test('Stickers consulta los archivos nuevos aunque sus reglas estén en caché', async () => {
  let reads = 0;
  let assets = [];
  const { load } = createModuleLoader(
    { Request, Response },
    {
      'server-only': {},
      '../../../features/audio-library/repository': {
        getAudioAssets: async () => assets,
      },
      '../../../features/emote-sounds/repository': {
        getSoundSettings: async () => {
          reads++;
          return { emotes: [], rules: [] };
        },
      },
      '../../../features/auth/server': { createServerAuthClient: async () => ({}) },
      '../../../features/auth/config': {},
      '../../../features/live/backend-control': {
        controlBackend: async () => ({
          status: { state: 'disconnected' },
          audioReady: false,
        }),
      },
      '../../../features/live/runtime': {},
      '../../../features/live/lifecycle': {
        getLiveAccess: async () => ({
          status: 'active',
          user: { id: 'owner' },
          account: {},
        }),
      },
    },
  );
  const { GET } = load('../src/app/api/emote-sounds/route.ts');
  const request = () => new Request('https://live.example.test/api/emote-sounds');
  assert.deepEqual((await (await GET(request())).json()).assets, []);
  assets = [{ path: 'owner/new.mp3', fileName: 'nuevo.mp3' }];
  const response = await GET(request());
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).assets, assets);
  assert.equal(reads, 1);
});
