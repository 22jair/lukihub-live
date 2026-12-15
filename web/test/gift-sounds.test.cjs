const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');
const giftId = require('../src/features/gifts/data/catalog.json').gifts[0].id;

function fixture() {
  const state = {
    active: true,
    rules: [],
    commands: [],
    assets: [
      { user_id: 'owner', audio_path: 'owner/sound.mp3', file_name: 'sound.mp3' },
      { user_id: 'other', audio_path: 'other/sound.mp3', file_name: 'private.mp3' },
    ],
  };
  const client = {
    from(table) {
      const filters = [];
      let removing = false;
      const rows = table === 'live_audio_assets' ? state.assets : state.rules;
      const matches = (row) => filters.every(([key, value]) => row[key] === value);
      const result = () => {
        const data = rows.filter(matches);
        if (removing) state.rules = rows.filter((row) => !matches(row));
        return { data, error: null };
      };
      return {
        select() {
          return this;
        },
        eq(key, value) {
          filters.push([key, value]);
          return this;
        },
        order() {
          return this;
        },
        delete() {
          removing = true;
          return this;
        },
        async maybeSingle() {
          return { data: result().data[0] ?? null, error: null };
        },
        async upsert(row) {
          state.rules = state.rules.filter(
            (item) => item.user_id !== row.user_id || item.gift_id !== row.gift_id,
          );
          state.rules.push(row);
          return { error: null };
        },
        then(resolve) {
          return Promise.resolve(result()).then(resolve);
        },
      };
    },
    storage: {
      from: () => ({
        createSignedUrl: async (path) => ({
          data: { signedUrl: `https://example.test/${path}` },
          error: null,
        }),
      }),
    },
  };
  class LiveControlError extends Error {}
  const { load } = createModuleLoader(
    { Request, Response, File, FormData, Buffer },
    {
      'server-only': {},
      '../../../features/auth/config': {
        getAppOrigin: () => 'https://live.example.test',
      },
      '../../../features/auth/server': { createServerAuthClient: async () => client },
      '../../../features/live/lifecycle': {
        getLiveAccess: async () =>
          state.active
            ? { status: 'active', user: { id: 'owner' }, account: { userId: 'owner' } }
            : { status: 'missing' },
      },
      '../../../features/live/runtime': { ensureLiveRuntime: async () => {} },
      '../../../features/live/backend-control': {
        LiveControlError,
        controlBackend: async (action, account, _username, _signal, payload) => {
          state.commands.push({ action, account, payload });
          if (state.offline)
            throw new LiveControlError('Abre primero tu fuente de audio.');
          return { audioReady: true };
        },
      },
    },
  );
  return { state, route: load('../src/app/api/gift-sounds/route.ts') };
}

function command(action, values = {}, origin = 'https://live.example.test') {
  const form = new FormData();
  for (const [key, value] of Object.entries({ action, giftId, ...values }))
    form.set(key, value);
  return new Request('https://live.example.test/api/gift-sounds', {
    method: 'POST',
    headers: { origin },
    body: form,
  });
}
const fields = {
  path: 'owner/sound.mp3',
  volume: '45',
  cooldown: '3',
  enabled: 'on',
  audience: 'moderators_and_subscribers',
};

test('Regalos: sesión, origen y propiedad se comprueban antes de guardar o escuchar', async () => {
  const { state, route } = fixture();
  state.active = false;
  assert.equal((await route.GET()).status, 401);
  assert.equal((await route.POST(command('save', fields))).status, 401);
  state.active = true;
  assert.equal(
    (await route.POST(command('save', fields, 'https://other.test'))).status,
    403,
  );
  assert.equal(
    (await route.POST(command('save', { ...fields, path: 'other/sound.mp3' }))).status,
    400,
  );
  assert.equal(state.rules.length, 0);
  assert.equal((await route.POST(command('preview'))).status, 400);
  assert.equal((await route.POST(command('test'))).status, 400);
  assert.equal(state.commands.length, 0);
});

test('Regalos: guardar, listar, escuchar y probar mantienen el MP3 privado y no simulan regalos', async () => {
  const { state, route } = fixture();
  const saved = await route.POST(command('save', { ...fields, userId: 'other' }));
  assert.equal(saved.status, 200);
  assert.equal(state.rules[0].user_id, 'owner');
  const settings = await route.GET();
  assert.equal(settings.headers.get('Cache-Control'), 'private, no-store');
  const data = await settings.json();
  assert.equal(data.assets.length, 1);
  assert.deepEqual(data.rules, [
    {
      giftId,
      path: fields.path,
      volume: 45,
      cooldown: 3,
      enabled: true,
      audience: 'moderators_and_subscribers',
      minimumFanLevel: null,
    },
  ]);
  assert.deepEqual(await (await route.POST(command('preview'))).json(), {
    url: 'https://example.test/owner/sound.mp3',
    volume: 45,
  });
  assert.equal((await route.POST(command('test'))).status, 200);
  assert.deepEqual(
    state.commands.map((entry) => entry.action),
    ['gift-rules-changed', 'gift-test'],
  );
  assert.equal(state.commands[1].payload.giftId, giftId);
  assert.equal(Object.keys(state.commands[1].payload).join(','), 'giftId');
  assert.equal((await route.POST(command('delete'))).status, 200);
  assert.equal(state.rules.length, 0);
  assert.equal(state.assets.length, 2);
});

test('Regalos: límites de volumen, espera y catálogo se validan antes del guardado', async () => {
  const { state, route } = fixture();
  for (const invalid of [
    { volume: '101' },
    { cooldown: '-1' },
    { cooldown: '31' },
    { giftId: 'demo' },
    { giftId: '99999999999999999999999999' },
  ]) {
    assert.equal(
      (await route.POST(command('save', { ...fields, ...invalid }))).status,
      400,
    );
  }
  assert.equal(state.rules.length, 0);
  assert.equal(state.commands.length, 0);
});

test('Regalos: guardar sin backend conserva la regla e informa que la fuente queda pendiente', async () => {
  const { state, route } = fixture();
  state.offline = true;
  const response = await route.POST(command('save', fields));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, synced: false });
  assert.equal(state.rules.length, 1);
  assert.equal((await route.POST(command('test'))).status, 409);
});

test('Regalos: guarda las audiencias compartidas y rechaza selecciones o niveles inválidos', async () => {
  const { state, route } = fixture();
  for (const audience of [
    'public',
    'moderators',
    'subscribers',
    'moderators_and_subscribers',
  ]) {
    assert.equal(
      (await route.POST(command('save', { ...fields, audience, minimumFanLevel: '99' })))
        .status,
      200,
    );
    assert.equal(state.rules[0].audience, audience);
    assert.equal(state.rules[0].minimum_fan_level, null);
  }
  assert.equal(
    (
      await route.POST(
        command('save', {
          ...fields,
          audience: 'moderators_and_fan_club',
          minimumFanLevel: '20',
        }),
      )
    ).status,
    200,
  );
  const saved = state.rules[0];
  assert.equal(saved.audience, 'moderators_and_fan_club');
  assert.equal(saved.minimum_fan_level, 20);
  const count = state.commands.length;
  for (const invalid of [
    { audience: '' },
    { audience: 'unknown' },
    { audience: 'fan_club' },
    { audience: 'fan_club', minimumFanLevel: '0' },
    { audience: 'fan_club', minimumFanLevel: '1000' },
    { audience: 'fan_club', minimumFanLevel: '1e2' },
  ]) {
    assert.equal(
      (await route.POST(command('save', { ...fields, ...invalid }))).status,
      400,
    );
    assert.equal(state.rules[0], saved);
  }
  assert.equal(state.commands.length, count);
});
