const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { createModuleLoader } = require('./load-typescript.cjs');

const modulePath = '../src/features/live/browser-session.ts';
const signal = () => new AbortController().signal;

function credentials() {
  return {
    id: randomUUID(),
    controlToken: randomBytes(32).toString('hex'),
    viewToken: randomBytes(32).toString('hex'),
  };
}

function browser() {
  const saved = new Map();
  const requests = [];
  const { load, context } = createModuleLoader({
    window: {
      location: { hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000' },
      sessionStorage: {
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, value),
      },
    },
    async fetch(url, options) {
      requests.push({ url, options });
      return { ok: true, status: 200, json: async () => credentials() };
    },
  });
  return { ...load(modulePath), context, saved, requests };
}

test('Cada almacenamiento de pestaña obtiene su sesión; recargar reutiliza las credenciales', async () => {
  const first = browser();
  const second = browser();
  const a = await first.getOrCreateBrowserSession(signal());
  const b = await second.getOrCreateBrowserSession(signal());
  assert.notEqual(a.id, b.id);
  assert.equal(first.requests[0].url, 'http://127.0.0.1:4100/sessions');

  const reloaded = await first.getOrCreateBrowserSession(signal());
  assert.equal(reloaded.id, a.id);
  assert.equal(first.requests.length, 2);
  assert.equal(first.requests[1].url, 'http://127.0.0.1:4100/status');
  assert.equal(
    first.requests[1].options.headers.authorization,
    `Bearer ${a.controlToken}`,
  );
});

test('La jarra lleva únicamente la clave de lectura y no expone la clave de control', async () => {
  const instance = browser();
  const session = await instance.getOrCreateBrowserSession(signal());
  const url = new URL(instance.createJarUrl(session, 'http://127.0.0.1:3000'));
  const query = url.searchParams;
  assert.equal(url.pathname, '/overlays/bombonera-navidad/index.html');
  assert.equal(url.searchParams.get('live'), '1');
  assert.equal(query.get('session'), session.id);
  assert.equal(query.get('token'), session.viewToken);
  assert.ok(!url.href.includes(session.controlToken));
  assert.equal(url.hash, '');
  assert.ok(url.search.includes(session.viewToken));
});

test('Una sesión vencida se reemplaza; un fallo temporal no crea sesiones adicionales', async () => {
  const instance = browser();
  const original = await instance.getOrCreateBrowserSession(signal());
  let creates = 0;
  instance.context.fetch = async (url) => {
    if (url.endsWith('/status')) return { ok: false, status: 401 };
    creates++;
    return { ok: true, json: async () => credentials() };
  };
  const renewed = await instance.getOrCreateBrowserSession(signal());
  assert.notEqual(renewed.id, original.id);
  assert.equal(creates, 1);

  instance.context.fetch = async () => ({ ok: false, status: 503 });
  await assert.rejects(instance.getOrCreateBrowserSession(signal()), /recuperar/);
  assert.equal(creates, 1);
});

test('Una creación abortada no reemplaza las credenciales de un montaje posterior', async () => {
  const instance = browser();
  let finish;
  instance.context.fetch = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const canceled = new AbortController();
  const first = instance.getOrCreateBrowserSession(canceled.signal);
  canceled.abort();
  instance.context.fetch = async () => ({ ok: true, json: async () => credentials() });
  const second = await instance.getOrCreateBrowserSession(signal());
  finish({ ok: true, json: async () => credentials() });
  await first;

  instance.context.fetch = async () => ({ ok: true });
  assert.equal((await instance.getOrCreateBrowserSession(signal())).id, second.id);
});

test('Almacenamiento bloqueado o corrupto no mezcla sesiones ni rompe la inicialización', async () => {
  const instance = browser();
  instance.saved.set('lukihub-live.session.v1', '{invalid');
  assert.ok(await instance.getOrCreateBrowserSession(signal()));
  instance.context.window.sessionStorage = {
    getItem() {
      throw new Error('storage blocked');
    },
    setItem() {
      throw new Error('storage blocked');
    },
  };
  assert.ok(await instance.getOrCreateBrowserSession(signal()));
  assert.equal(instance.parseBrowserSession({ id: 'not-a-session' }), null);
});

test('Una respuesta sin credenciales completas nunca habilita la jarra', async () => {
  const instance = browser();
  instance.context.fetch = async () => ({
    ok: true,
    json: async () => ({ id: 'missing-keys' }),
  });
  await assert.rejects(instance.getOrCreateBrowserSession(signal()), /no valida/);
  assert.equal(instance.saved.size, 0);
});
