const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { createModuleLoader } = require('./load-typescript.cjs');

const secret = () => randomBytes(32).toString('hex');
const credentials = () => ({
  id: randomUUID(),
  controlToken: secret(),
  viewToken: secret(),
});
const link = () => ({ id: randomUUID(), key: secret(), session: null });

function runtimeEnvironment() {
  const links = new Map();
  const sessions = new Map();
  const requests = [];
  let outage = false;
  const repository = {
    async getOrCreateJarLink(userId) {
      if (!links.has(userId)) links.set(userId, link());
      return structuredClone(links.get(userId));
    },
    async bindJarSession(previous, session) {
      const current = [...links.values()].find((entry) => entry.id === previous.id);
      if (current.session?.id !== previous.session?.id) return false;
      current.session = session;
      return true;
    },
  };
  const { load } = createModuleLoader(
    {
      process: { env: {} },
      async fetch(url, options) {
        requests.push({ path: url.pathname, options });
        if (outage) return { ok: false, status: 503 };
        if (url.pathname === '/status') {
          const current = sessions.get(options.headers['x-session-id']);
          const ok =
            current && options.headers.authorization === 'Bearer ' + current.controlToken;
          return { ok: Boolean(ok), status: ok ? 200 : 401 };
        }
        assert.equal(url.pathname, '/sessions');
        const session = credentials();
        sessions.set(session.id, session);
        return { ok: true, json: async () => session };
      },
    },
    { 'server-only': {}, './links-repository': repository },
  );
  return {
    ...load('../src/features/live/jar-runtime.ts'),
    load,
    links,
    sessions,
    requests,
    outage: () => {
      outage = true;
    },
  };
}

test('La misma cuenta recupera su enlace y su sesion en distintas aperturas; otra queda aislada', async () => {
  const env = runtimeEnvironment();
  const a = await env.ensureJarRuntime('account-a', new AbortController().signal);
  const again = await env.ensureJarRuntime('account-a', new AbortController().signal);
  const b = await env.ensureJarRuntime('account-b', new AbortController().signal);
  assert.equal(again.id, a.id);
  assert.notEqual(b.id, a.id);
  assert.notEqual(env.links.get('account-a').key, env.links.get('account-b').key);
  assert.equal(env.requests.filter((r) => r.path === '/sessions').length, 2);
});

test('Reiniciar el backend cambia solo las credenciales temporales y conserva la URL de la jarra', async () => {
  const env = runtimeEnvironment();
  const { createPermanentJarUrl } = env.load('../src/features/live/links.ts');
  const first = await env.ensureJarRuntime('account-a', new AbortController().signal);
  const before = createPermanentJarUrl(
    env.links.get('account-a'),
    'http://localhost:3000',
  );
  env.sessions.clear();
  const renewed = await env.ensureJarRuntime('account-a', new AbortController().signal);
  assert.notEqual(first.id, renewed.id);
  assert.equal(
    createPermanentJarUrl(env.links.get('account-a'), 'http://localhost:3000'),
    before,
  );
  assert.equal(env.links.get('account-a').session.viewToken, renewed.viewToken);
  assert.ok(env.requests.every((r) => ['/sessions', '/status'].includes(r.path)));
});

test('Una caida temporal no reemplaza la sesion ni el enlace', async () => {
  const env = runtimeEnvironment();
  const first = await env.ensureJarRuntime('account-a', new AbortController().signal);
  env.outage();
  await assert.rejects(
    env.ensureJarRuntime('account-a', new AbortController().signal),
    /comprobar/,
  );
  assert.equal(env.links.get('account-a').session.id, first.id);
  assert.equal(env.requests.filter((r) => r.path === '/sessions').length, 1);
});

test('Dos inicializaciones concurrentes acuerdan una sola sesion publicada', async () => {
  const env = runtimeEnvironment();
  const [a, b] = await Promise.all([
    env.ensureJarRuntime('account-a', new AbortController().signal),
    env.ensureJarRuntime('account-a', new AbortController().signal),
  ]);
  assert.equal(a.id, b.id);
  assert.equal(env.links.get('account-a').session.id, a.id);
});

test('La API de control verifica origen y cuenta; no acepta propietarios enviados por el navegador', async () => {
  let auth = { status: 'anonymous', user: null };
  const owners = [];
  const current = credentials();
  const { load } = createModuleLoader(
    { Request, Response, process: { env: { APP_URL: 'http://localhost:3000' } } },
    {
      '../../../../features/auth/server': { getAuthState: async () => auth },
      '../../../../features/live/jar-runtime': {
        ensureJarRuntime: async (id) => {
          owners.push(id);
          return current;
        },
      },
    },
  );
  const { POST } = load('../src/app/api/live/session/route.ts');
  const request = (origin = 'http://localhost:3000') =>
    new Request('http://localhost:3000/api/live/session', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: '{"user_id":"forged"}',
    });
  assert.equal((await POST(request())).status, 401);
  auth = { status: 'authenticated', user: { id: 'verified-account' } };
  assert.equal((await POST(request('https://evil.example'))).status, 403);
  const response = await POST(request());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).controlToken, current.controlToken);
  assert.deepEqual(owners, ['verified-account']);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
});

test('La fuente no requiere Google, valida su clave y devuelve exclusivamente lectura sin cache', async () => {
  const id = randomUUID(),
    key = secret();
  const runtime = credentials();
  let calls = 0;
  const { load } = createModuleLoader(
    { Request, Response },
    {
      '../../../../features/live/links-repository': {
        async resolveJarSource(linkId, candidate) {
          calls++;
          assert.equal(linkId, id);
          return candidate === key
            ? {
                session: runtime.id,
                token: runtime.viewToken,
                controlToken: runtime.controlToken,
              }
            : null;
        },
      },
    },
  );
  const { GET } = load('../src/app/api/overlay-source/[id]/route.ts');
  const get = (token) =>
    GET(
      new Request('http://127.0.0.1:3000/api/overlay-source/' + id, {
        headers: token ? { authorization: 'Bearer ' + token } : {},
      }),
      { params: Promise.resolve({ id }) },
    );
  assert.equal((await get(null)).status, 404);
  assert.equal(calls, 0);
  assert.equal((await get(secret())).status, 404);
  const response = await get(key);
  const data = await response.json();
  assert.deepEqual(data, { session: runtime.id, token: runtime.viewToken });
  assert.ok(!JSON.stringify(data).includes(runtime.controlToken));
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
});

test('El socket del panel detecta una sesion vencida y pide recuperarla en vez de reusar la anterior', () => {
  let socket,
    expired = 0,
    timers = 0;
  const { load } = createModuleLoader({
    WebSocket: class {
      constructor() {
        socket = this;
      }
      close() {}
    },
    setTimeout() {
      timers++;
    },
    clearTimeout() {},
  });
  const { subscribeToLiveStatus } = load('../src/features/live/status-connection.ts');
  const stop = subscribeToLiveStatus('ws://localhost:4100/events', {
    onStatus() {},
    onConnection() {},
    onSessionExpired: () => {
      expired++;
    },
  });
  socket.onclose({ code: 4401 });
  assert.equal(expired, 1);
  assert.equal(timers, 0);
  stop();
});
