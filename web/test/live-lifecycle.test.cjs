const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createModuleLoader } = require('./load-typescript.cjs');

const identity = () => ({ userId: randomUUID(), sessionId: randomUUID(), version: 1 });

function lifecycle(data, options = {}) {
  const calls = [];
  const current = options.identity || identity();
  const auth = options.auth || { status: 'authenticated', user: { id: current.userId } };
  const { load } = createModuleLoader(
    {},
    {
      'server-only': {},
      react: { cache: (fn) => fn },
      '../auth/server': {
        getAuthState: async () => auth,
        createServerAuthClient: async () => ({
          rpc: async (name) => {
            calls.push(name);
            if (name === 'activate_live_session')
              return { data: { status: 'active', ...current } };
            return { data, error: options.rpcError };
          },
        }),
      },
      './backend-control': {
        controlBackend: async (action, account) => {
          calls.push({ action, account });
          if (options.backendError) throw options.backendError;
        },
      },
      '../chat-voice/synthesis-queue': {
        cancelVoiceSynthesis: (sessionId) =>
          calls.push({ cancelVoiceSynthesis: sessionId }),
      },
    },
  );
  return { ...load('../src/features/live/lifecycle.ts'), calls, current };
}

test('Live: una sesion cerrada, sustituida o expirada no se reactiva al recargar', async () => {
  for (const status of ['closed', 'replaced', 'expired']) {
    const env = lifecycle({ status });
    assert.equal((await env.getLiveAccess()).status, 'replaced');
    assert.deepEqual(env.calls, ['live_session_status']);
  }
  const replacedSession = randomUUID();
  const replaced = lifecycle({
    status: 'replaced',
    userId: identity().userId,
    previousSessionId: replacedSession,
    version: 2,
  });
  const replacedAccess = await replaced.getLiveAccess();
  assert.equal(replacedAccess.status, 'replaced');
  assert.equal(replacedAccess.account.previousSessionId, replacedSession);
  const anonymous = lifecycle(null, { auth: { status: 'anonymous' } });
  assert.equal((await anonymous.getLiveAccess()).status, 'anonymous');
  assert.equal(anonymous.calls.length, 0);
});

test('Live: solo una cuenta anterior sin inicializar se migra sin otro login', async () => {
  const env = lifecycle({ status: 'uninitialized' });
  const access = await env.getLiveAccess();
  assert.equal(access.status, 'active');
  assert.equal(access.account.sessionId, env.current.sessionId);
  assert.deepEqual(env.calls.slice(0, 2), [
    'live_session_status',
    'activate_live_session',
  ]);
  assert.equal(env.calls[2].action, 'activate');
  const other = identity();
  const invalid = lifecycle({ status: 'active', ...other });
  assert.equal((await invalid.getLiveAccess()).status, 'replaced');
  const offline = lifecycle(null, { rpcError: new Error('offline') });
  assert.equal((await offline.getLiveAccess()).status, 'unavailable');
});

test('Live: cerrar un login sustituido no detiene la conexion del login nuevo', async () => {
  const old = lifecycle({ status: 'superseded' });
  await old.stopLiveSession();
  assert.deepEqual(old.calls, ['end_live_session']);
  const current = identity();
  const active = lifecycle({
    status: 'inactive',
    ...current,
    sessionId: null,
    previousSessionId: current.sessionId,
    version: 2,
  });
  await active.stopLiveSession();
  assert.equal(active.calls[2].action, 'deactivate');
  assert.equal(active.calls[2].account.sessionId, null);
  assert.equal(active.calls[1].cancelVoiceSynthesis, current.sessionId);
  const failing = lifecycle(
    {
      status: 'inactive',
      ...current,
      sessionId: null,
      previousSessionId: current.sessionId,
      version: 2,
    },
    {
      backendError: new Error('offline'),
    },
  );
  await assert.rejects(failing.stopLiveSession(), /offline/);
});

test('Live: Next firma un sobre que el backend verifica y el navegador no puede alterar', async () => {
  const secret = 'b'.repeat(64);
  const current = identity();
  const proof = await import('../../backend/src/security/control-proof.mjs');
  const calls = [];
  const { load } = createModuleLoader(
    {
      process: { env: { LIVE_CONTROL_SECRET: secret } },
      async fetch(url, options) {
        const body = JSON.parse(options.body);
        proof.verifyControlRequest(secret, options.headers, body);
        assert.throws(() =>
          proof.verifyControlRequest(secret, options.headers, {
            ...body,
            account: { ...body.account, version: 999 },
          }),
        );
        calls.push({ url, options, body });
        return Response.json({ active: true });
      },
    },
    { 'server-only': {} },
  );
  const { controlBackend } = load('../src/features/live/backend-control.ts');
  await controlBackend('connect', current, 'streamer');
  assert.equal(calls[0].url.pathname, '/control');
  assert.deepEqual(calls[0].body.account, current);
  assert.equal(calls[0].body.username, 'streamer');
  assert.equal(calls[0].options.cache, 'no-store');
  assert.ok(!calls[0].options.body.includes(secret));
});

test('Live: comandos exigen origen y login vigentes; ignoran identidades enviadas por el navegador', async () => {
  const current = identity();
  let access = { status: 'active', account: current };
  const calls = [];
  const { load } = createModuleLoader(
    {
      Request,
      Response,
      process: { env: { APP_URL: 'http://localhost:3000' } },
    },
    {
      '../../../../../features/fortune-cookie/repository': {
        getFortuneConfiguration: async () => ({
          settings: {
            theme: 'classic',
            background: 'theme',
            gift: null,
            categories: ['amor'],
          },
          revision: 0,
        }),
      },
      '../../../../../features/live/lifecycle': { getLiveAccess: async () => access },
      '../../../../../features/chat-voice/settings-repository': {
        getChatVoiceSettings: async () => ({
          audience: 'public',
          voiceRules: {
            paisana_jacinta: { audience: 'moderators', minimumFanLevel: null },
          },
        }),
      },
      '../../../../../features/live/runtime': {
        ensureLiveRuntime: async (account) => {
          calls.push({ account });
        },
      },
      '../../../../../features/live/backend-control': {
        LiveControlError: class extends Error {},
        controlBackend: async (action, account, username) => {
          calls.push({ action, account, username });
          return { type: 'status', connected: true };
        },
      },
    },
  );
  const { POST } = load('../src/app/api/live/commands/[command]/route.ts');
  const request = (body, origin = 'http://localhost:3000') =>
    new Request('http://localhost:3000/api/live/commands/connect', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body,
    });
  const send = (body, origin, command = 'connect') =>
    POST(request(body, origin), { params: Promise.resolve({ command }) });
  assert.equal((await send('{}', 'https://evil.test')).status, 403);
  assert.equal((await send('{}', undefined, 'activate')).status, 404);
  for (const body of ['null', '[]', '{"username":"bad user"}', 'x'.repeat(1025)]) {
    assert.equal((await send(body)).status, 400);
  }
  assert.equal(calls.length, 0);
  const response = await send(
    JSON.stringify({ username: '@ari.23ff', userId: 'forged', version: 99 }),
  );
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(calls[1].action, 'fortune-settings');
  assert.equal(calls[2].action, 'chat-session');
  assert.equal(calls[3].account, current);
  assert.equal(calls[3].username, 'ari.23ff');
  access = { status: 'replaced' };
  const denied = await send('{"username":"ari.23ff"}');
  assert.equal(denied.status, 401);
  assert.equal((await denied.json()).code, 'LIVE_SESSION_REPLACED');
  assert.equal(calls.length, 4);
});
