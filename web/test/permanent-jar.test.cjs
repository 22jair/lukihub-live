const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { createModuleLoader } = require('./load-typescript.cjs');
const { createClient } = require('@supabase/supabase-js');
const {
  createAccountController,
} = require('../../backend/src/live/account-controller.mjs');
const { createSessionRegistry } = require('../../backend/src/live/session-registry.mjs');

const secret = () => randomBytes(32).toString('hex');
const credentials = () => ({
  id: randomUUID(),
  controlToken: secret(),
  viewToken: secret(),
});
const account = (userId) => ({ userId, sessionId: randomUUID(), version: 1 });
const accountA = account(randomUUID());
const accountB = account(randomUUID());

function runtimeEnvironment(t) {
  const links = new Map();
  const requests = [];
  const db = [];
  let outage = false;
  let now = 0;
  let denyBind = false;

  function startBackend() {
    const registry = createSessionRegistry({
      createSession: () => ({ subscribe: () => () => {}, async disconnect() {} }),
      now: () => now,
      idleTtlMs: 1000,
    });
    return { registry, controller: createAccountController({ sessions: registry }) };
  }

  let backend = startBackend();
  t.after(() => backend.registry.close());

  const config = { url: 'https://supabase.fixture', publishableKey: secret() };
  const client = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch(input, { method, body, signal }) {
        signal?.throwIfAborted();
        const url = new URL(input);
        if (url.pathname === '/rest/v1/rpc/bind_live_runtime') {
          const values = JSON.parse(body);
          db.push({ action: 'bind', values });
          if (denyBind) {
            return Response.json(
              { code: '42501', message: 'Sesion de Live reemplazada' },
              { status: 403 },
            );
          }
          const current = [...links.values()].find((row) => row.id === values.p_link_id);
          if (!current) return Response.json(false);
          Object.assign(current, {
            backend_session_id: values.p_session_id,
            backend_control_token: values.p_control_token,
            backend_view_token: values.p_view_token,
          });
          return Response.json(true);
        }
        assert.equal(url.pathname, '/rest/v1/live_overlay_links');
        if (method === 'POST') {
          const { kind, user_id: userId } = JSON.parse(body);
          assert.equal(kind, 'gift-jar');
          assert.equal(url.searchParams.get('on_conflict'), 'user_id,kind');
          db.push({ action: 'create', userId });
          if (links.has(userId)) return Response.json([], { status: 201 });
          const created = { id: randomUUID(), link_token: secret() };
          links.set(userId, created);
          return Response.json([created], { status: 201 });
        }
        assert.equal(method, 'GET');
        assert.equal(url.searchParams.get('kind'), 'eq.gift-jar');
        const userId = url.searchParams.get('user_id').slice(3);
        db.push({ action: 'read', userId });
        const current = links.get(userId);
        return Response.json(current ? [current] : []);
      },
    },
  });

  const { load } = createModuleLoader(
    { Buffer, Request, Response, process: { env: { APP_URL: 'http://localhost:3000' } } },
    {
      'server-only': {},
      '../auth/server': { createServerAuthClient: async () => client },
      '../../../features/live/lifecycle': {
        getLiveAccess: async () => ({ status: 'active', account: accountA }),
      },
      '../../../../features/live/lifecycle': {
        getLiveAccess: async () => ({ status: 'active', account: accountA }),
      },
      './backend-control': {
        async controlBackend(action, identity, _username, signal) {
          signal.throwIfAborted();
          requests.push({ action, identity });
          if (outage) throw new Error('No se pudo comprobar el backend.');
          return backend.controller.execute({ action, account: identity });
        },
      },
    },
  );
  return {
    ...load('../src/features/live/runtime.ts'),
    ...load('../src/features/live/links-repository.ts'),
    load,
    links,
    db,
    requests,
    restart: async () => {
      await backend.registry.close();
      backend = startBackend();
    },
    expire: () => {
      now += 1000;
    },
    outage: () => {
      outage = true;
    },
    denyBind: () => {
      denyBind = true;
    },
  };
}

test('La misma cuenta reutiliza el runtime en dos pestañas sin escrituras adicionales', async (t) => {
  const env = runtimeEnvironment(t);
  const signal = new AbortController().signal;
  const a = await env.ensureLiveRuntime(accountA, signal);
  assert.deepEqual(
    env.db.map(({ action }) => action),
    ['read', 'create', 'bind'],
  );
  const panel = env.load('../src/app/api/live/session/route.ts');
  const sounds = env.load('../src/app/api/emote-sounds/route.ts');
  const origin = 'http://localhost:3000';
  const form = new FormData();
  form.set('action', 'initialize');
  const [left, right] = await Promise.all([
    panel.POST(
      new Request(origin + '/api/live/session', { method: 'POST', headers: { origin } }),
    ),
    sounds.POST(
      new Request(origin + '/api/emote-sounds', {
        method: 'POST',
        headers: { origin },
        body: form,
      }),
    ),
  ]);
  assert.equal(left.status, 200);
  assert.equal(right.status, 200);
  assert.deepEqual(await left.json(), { id: a.id, viewToken: a.viewToken });
  assert.deepEqual(await right.json(), { ok: true });
  assert.deepEqual(
    env.db.map(({ action }) => action),
    ['read', 'create', 'bind', 'read', 'read'],
  );

  const b = await env.ensureLiveRuntime(accountB, signal);
  assert.notEqual(b.id, a.id);
  assert.notEqual(
    env.links.get(accountA.userId).link_token,
    env.links.get(accountB.userId).link_token,
  );
});

test('Reinicio y expiración de Node publican nuevas credenciales con la misma URL de la jarra', async (t) => {
  const env = runtimeEnvironment(t);
  const { createPermanentJarUrl } = env.load('../src/features/live/links.ts');
  const signal = new AbortController().signal;
  const link = await env.getOrCreateJarLink(accountA.userId);
  const before = createPermanentJarUrl(link, 'http://localhost:3000');
  let previous = await env.ensureLiveRuntime(accountA, signal);

  for (const renew of [env.restart, env.expire]) {
    await renew();
    const fresh = await env.ensureLiveRuntime(accountA, signal);
    assert.notEqual(fresh.id, previous.id);
    const published = await env.getOrCreateJarLink(accountA.userId);
    assert.equal(createPermanentJarUrl(published, 'http://localhost:3000'), before);
    assert.deepEqual(published.session, fresh);
    previous = fresh;
  }
  assert.equal(env.db.filter(({ action }) => action === 'create').length, 1);
  assert.equal(env.db.filter(({ action }) => action === 'bind').length, 3);
  assert.ok(env.requests.every(({ action }) => action === 'session'));
});

test('La publicación vuelve a vincular si cambiaron las claves y envía la versión vigente', async (t) => {
  const env = runtimeEnvironment(t);
  const signal = new AbortController().signal;
  const identity = { ...accountA, version: 3 };
  const current = await env.ensureLiveRuntime(identity, signal);
  const stored = env.links.get(identity.userId);
  stored.backend_control_token = secret();

  await env.ensureLiveRuntime(identity, signal);
  assert.equal(stored.backend_control_token, current.controlToken);
  stored.backend_view_token = secret();
  await env.ensureLiveRuntime(identity, signal);
  assert.equal(stored.backend_view_token, current.viewToken);
  assert.equal(env.db.filter(({ action }) => action === 'bind').length, 3);
  assert.equal(env.db.at(-1).values.p_version, 3);
});

test('Una caída temporal de Node conserva la sesión publicada y no consulta Supabase', async (t) => {
  const env = runtimeEnvironment(t);
  const signal = new AbortController().signal;
  const first = await env.ensureLiveRuntime(accountA, signal);
  const count = env.db.length;
  env.outage();
  await assert.rejects(env.ensureLiveRuntime(accountA, signal), /comprobar/);
  assert.equal(env.links.get(accountA.userId).backend_session_id, first.id);
  assert.equal(env.db.length, count);
});

test('Dos inicializaciones en frío comparten el enlace y el runtime aunque compitan por la inserción', async (t) => {
  const env = runtimeEnvironment(t);
  const [a, b] = await Promise.all([
    env.ensureLiveRuntime(accountA, new AbortController().signal),
    env.ensureLiveRuntime(accountA, new AbortController().signal),
  ]);
  assert.equal(a.id, b.id);
  assert.equal(env.links.size, 1);
  assert.equal(env.links.get(accountA.userId).backend_session_id, a.id);
  assert.ok(
    env.db
      .filter(({ action }) => action === 'bind')
      .every(({ values }) => values.p_link_id === env.links.get(accountA.userId).id),
  );
});

test('Una publicación rechazada o una petición cancelada no devuelve un runtime listo', async (t) => {
  const env = runtimeEnvironment(t);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(env.ensureLiveRuntime(accountA, controller.signal), {
    name: 'AbortError',
  });
  assert.equal(env.requests.length, 0);
  assert.deepEqual(env.db, []);

  env.denyBind();
  await assert.rejects(
    env.ensureLiveRuntime(accountA, new AbortController().signal),
    /No se pudo publicar la sesión de Live/,
  );
  const link = await env.getOrCreateJarLink(accountA.userId);
  assert.equal(link.session, null);
});

test('La API de control verifica origen y cuenta; no acepta propietarios enviados por el navegador', async () => {
  let auth = { status: 'anonymous', user: null };
  const owners = [];
  const current = credentials();
  const { load } = createModuleLoader(
    { Request, Response, process: { env: { APP_URL: 'http://localhost:3000' } } },
    {
      'server-only': {},
      '../../../../features/live/lifecycle': { getLiveAccess: async () => auth },
      '../../../../features/live/runtime': {
        ensureLiveRuntime: async (identity) => {
          owners.push(identity.userId);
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
  auth = {
    status: 'active',
    user: { id: 'verified-account' },
    account: account('verified-account'),
  };
  assert.equal((await POST(request('https://evil.example'))).status, 403);
  const response = await POST(request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    id: current.id,
    viewToken: current.viewToken,
  });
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
