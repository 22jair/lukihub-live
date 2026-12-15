const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createModuleLoader } = require('./load-typescript.cjs');
const id = '11111111-2222-3333-4444-555555555555';
const key = 'a'.repeat(64);
const settings = {
  theme: 'christmas',
  categories: ['amor'],
  background: '#203e32',
  gift: null,
};

test('Panel carga preferencias y enlace de muestra sin iniciar el runtime LIVE', async () => {
  const calls = [];
  const { load } = createModuleLoader(
    {},
    {
      '../../../../features/studio/access': {
        getStudioAccess: async () => ({ user: { id } }),
      },
      '../../../../features/fortune-cookie/repository': {
        getFortuneSettings: async (userId) => {
          calls.push(userId);
          return settings;
        },
      },
      '../../../../features/live/links-repository': {
        getOrCreateJarLink: async () => ({ id, key }),
      },
      '../../../../features/auth/config': { getAppOrigin: () => 'https://live.test' },
    },
  );
  const html = renderToStaticMarkup(
    await load('../src/app/panel/overlays/galleta/page.tsx').default(),
  );
  assert.deepEqual(calls, [id]);
  assert.match(html, /data-theme="christmas"/);
  assert.equal((html.match(/type="checkbox"[^>]*checked=""/g) || []).length, 1);
  assert.match(html, /index.html\?overlay=.*#key=/);
  assert.match(html, /Guardar configuración/);
  assert.match(
    html,
    /background:radial-gradient\(ellipse at 50% 38%, #203e32, rgb\(21, 40, 33\) 75%\)/,
  );
  assert.match(html, /Transparente para OBS/);
  assert.match(html, /type="color" value="#203e32"/);
  assert.match(html, /recárgala en OBS/);
  assert.equal((html.match(/<li(?:\s|>)/g) || []).length, 180);
  assert.doesNotMatch(html, /Preparar fuente|Diseño del fondo/);
});

test('Guardar valida identidad, origen, tamaño y categorías; solo escribe para el propietario', async () => {
  const writes = [];
  let active = true,
    fail = false;
  const { load } = createModuleLoader(
    { Request, Response },
    {
      '../../../features/auth/config': { getAppOrigin: () => 'https://live.test' },
      '../../../features/live/lifecycle': {
        getLiveAccess: async () =>
          active ? { status: 'active', user: { id } } : { status: 'anonymous' },
      },
      '../../../features/fortune-cookie/repository': {
        saveFortuneSettings: async (userId, value) => {
          if (fail) throw new Error('database');
          writes.push({ userId, settings: value });
          return value;
        },
      },
    },
  );
  const { POST } = load('../src/app/api/fortune-cookie/route.ts');
  const post = (body, origin = 'https://live.test') =>
    POST(
      new Request('https://live.test/api/fortune-cookie', {
        method: 'POST',
        headers: { origin, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );
  assert.equal((await post(settings, 'https://evil.test')).status, 403);
  active = false;
  assert.equal((await post(settings)).status, 401);
  active = true;
  for (const body of [
    { theme: 'other', categories: ['amor'] },
    { theme: 'classic', categories: [] },
    { theme: 'classic', categories: ['amor', 'amor'] },
    { ...settings, padding: 'x'.repeat(1100) },
    { ...settings, gift: { id: 'wrong', name: 'Donita' } },
    { ...settings, gift: { id: '5879', name: '' } },
    ...['red', '#123', 'url(https://example.com/a)', null, 42].map((background) => ({
      ...settings,
      background,
    })),
  ])
    assert.equal((await post(body)).status, 400);
  assert.equal(writes.length, 0);
  const response = await post({ ...settings, user_id: 'someone-else' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { settings });
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(JSON.parse(JSON.stringify(writes)), [{ userId: id, settings }]);
  fail = true;
  assert.equal((await post(settings)).status, 503);
});

test('Fuente privada entrega solo configuración, incluso sin runtime vinculado', async () => {
  let reads = 0,
    withRuntime = false,
    hydrated = 0;
  const { load } = createModuleLoader(
    { Request, Response },
    {
      '../../../../../features/live/backend-control': {
        controlBackend(action, account, _username, _signal, payload) {
          hydrated++;
          assert.equal(action, 'fortune-source');
          assert.equal(account, null);
          assert.equal(payload.revision, 0);
        },
      },
      '../../../../../features/fortune-cookie/repository': {
        resolveFortuneSource: async (receivedId, receivedKey) => {
          reads++;
          assert.equal(receivedId, id);
          return receivedKey === key
            ? {
                settings,
                revision: 0,
                session: withRuntime ? id : null,
                token: withRuntime ? key : null,
              }
            : null;
        },
      },
    },
  );
  const { GET } = load('../src/app/api/overlay-source/[id]/fortune/route.ts');
  const context = { params: Promise.resolve({ id }) };
  assert.equal((await GET(new Request('https://live.test/source'), context)).status, 404);
  assert.equal(reads, 0);
  assert.equal(
    (
      await GET(
        new Request('https://live.test/source', {
          headers: { authorization: 'Bearer ' + 'b'.repeat(64) },
        }),
        context,
      )
    ).status,
    404,
  );
  const response = await GET(
    new Request('https://live.test/source', {
      headers: { authorization: 'Bearer ' + key },
    }),
    context,
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { settings, live: null });
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(hydrated, 0);
  withRuntime = true;
  const connected = await GET(
    new Request('https://live.test/source', {
      headers: { authorization: 'Bearer ' + key },
    }),
    context,
  );
  assert.deepEqual(await connected.json(), {
    settings,
    live: { session: id, token: key },
  });
  assert.equal(hydrated, 1);
});

test('Fuente autónoma lee una vez y espera cerrada con el estilo guardado', async () => {
  for (const background of ['theme', '#203e32', 'transparent']) {
    const nodes = new Map();
    const node = (selector) => {
      if (!nodes.has(selector))
        nodes.set(selector, { hidden: true, dataset: {}, style: {}, append() {} });
      return nodes.get(selector);
    };
    const scene = node('.fortune-scene');
    scene.querySelector = node;
    scene.querySelectorAll = () => [];
    scene.dataset.phase = 'revealed';
    node('.fortune-paper').hidden = false;
    let reads = 0;
    const {
      categories,
      defaultFortuneSettings,
      fortuneCardBackground,
      parseFortuneSettings,
    } = await import('../public/overlays/fortune-cookie/model.mjs');
    const { phrases } = await import('../public/overlays/fortune-cookie/phrases.mjs');
    const environment = {
      URLSearchParams,
      AbortController,
      AbortSignal,
      categories,
      defaultFortuneSettings,
      fortuneCardBackground,
      parseFortuneSettings,
      phrases,
      location: { search: '?overlay=' + id, hash: '#key=' + key },
      window: { addEventListener() {} },
      connectFortuneSource: () => () => {},
      document: {
        body: { style: {}, classList: { add() {} } },
        querySelector: node,
        createElement: () => ({}),
      },
      fetch: async (url, options) => {
        reads++;
        assert.equal(url, `/api/overlay-source/${id}/fortune`);
        assert.equal(options.headers.authorization, 'Bearer ' + key);
        return {
          ok: true,
          json: async () => ({ settings: { ...settings, background } }),
        };
      },
      WebSocket: class {
        constructor() {
          throw new Error('No abrir sockets');
        }
      },
      setTimeout() {
        throw new Error('No sondear ni reintentar');
      },
      setInterval() {
        throw new Error('No sondear');
      },
    };
    const source = require('node:fs').readFileSync(
      require('node:path').join(
        __dirname,
        '../public/overlays/fortune-cookie/source.mjs',
      ),
      'utf8',
    );
    require('node:vm').runInNewContext(
      source.replace(/^import[\s\S]*?;\r?\n/gm, ''),
      environment,
    );
    await new Promise(setImmediate);
    assert.equal(reads, 1);
    assert.equal(scene.dataset.theme, 'christmas');
    assert.equal(
      node('.fortune-source-card').style.background,
      background === 'theme'
        ? ''
        : background === 'transparent'
          ? 'transparent'
          : 'radial-gradient(ellipse at 50% 38%, #203e32, rgb(21, 40, 33) 75%)',
    );
    assert.equal(node('.fortune-source-card').dataset.theme, 'christmas');
    assert.equal(node('.fortune-source-card').hidden, false);
    assert.equal(environment.document.body.style.backgroundColor, undefined);
    assert.equal(scene.hidden, false);
    assert.equal(scene.dataset.phase, 'idle');
    assert.equal(node('.fortune-paper').hidden, true);
    assert.equal(node('.fortune-message').textContent, undefined);
  }
});

test('Fondo: las preferencias sin fondo usan el diseño y se conservan color y transparencia', async () => {
  const { parseFortuneSettings } =
    await import('../public/overlays/fortune-cookie/model.mjs');
  assert.deepEqual(parseFortuneSettings({ theme: 'classic', categories: ['amor'] }), {
    theme: 'classic',
    categories: ['amor'],
    background: 'theme',
    gift: null,
  });
  assert.deepEqual(parseFortuneSettings({ ...settings, background: 'transparent' }), {
    ...settings,
    background: 'transparent',
  });
  assert.deepEqual(parseFortuneSettings(settings), settings);
});
