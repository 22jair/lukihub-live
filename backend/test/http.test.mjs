import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestHandler } from '../src/http/request-handler.mjs';
import { createSessionRegistry } from '../src/live/session-registry.mjs';
import { RequestError } from '../src/errors.mjs';
import { request, gift } from './helpers.mjs';

const allowedOrigins = new Set(['http://127.0.0.1:3000']);
const jsonHeaders = { 'content-type': 'application/json' };

function setup(overrides = {}) {
  const calls = [];
  const session = {
    status: { type: 'status', state: 'disconnected', username: '' },
    subscribe: () => () => {},
    async connect(username) {
      calls.push(['connect', username]);
      this.status = { type: 'status', state: 'connected', username };
    },
    async disconnect() {
      calls.push(['disconnect']);
      this.status = { type: 'status', state: 'disconnected', username: '' };
    },
    simulate() {
      calls.push(['simulate']);
      return gift;
    },
    ...overrides,
  };
  const sessions = createSessionRegistry({ createSession: () => session });
  const credentials = sessions.create();
  const handler = createRequestHandler({ sessions, allowedOrigins, maxBodyBytes: 2048 });
  const authHeaders = {
    authorization: `Bearer ${credentials.controlToken}`,
    'x-session-id': credentials.id,
  };
  const send = (options = {}) =>
    request(handler, {
      ...options,
      headers: { ...authHeaders, ...options.headers },
    });

  return { handler, calls, credentials, send };
}

test('HTTP: crea credenciales y conserva status, connect, disconnect y simulate por sesión', async () => {
  const { handler, send, calls } = setup();
  const created = await request(handler, {
    method: 'POST',
    url: '/sessions',
    headers: jsonHeaders,
    body: '{}',
  });
  assert.equal(created.code, 201);
  assert.equal(created.data.controlToken.length, 64);
  assert.notEqual(created.data.controlToken, created.data.viewToken);
  assert.equal(created.headers['Cache-Control'], 'no-store');
  assert.equal((await send()).data.state, 'disconnected');

  const connected = await send({
    method: 'POST',
    url: '/connect',
    headers: jsonHeaders,
    body: '{"username":"ari"}',
  });
  assert.equal(connected.code, 200);
  assert.equal(connected.data.username, 'ari');
  const simulated = await send({
    method: 'POST',
    url: '/simulate',
    headers: jsonHeaders,
  });
  assert.deepEqual(simulated.data, gift);
  const disconnected = await send({
    method: 'POST',
    url: '/disconnect',
    headers: jsonHeaders,
  });
  assert.equal(disconnected.data.state, 'disconnected');
  assert.deepEqual(calls, [['connect', 'ari'], ['simulate'], ['disconnect']]);
});

test('HTTP: exige clave de control y no acepta la clave de la jarra', async () => {
  const { handler, calls, credentials } = setup();
  for (const headers of [
    {},
    { authorization: `Bearer ${credentials.controlToken}` },
    { 'x-session-id': credentials.id },
    { 'x-session-id': credentials.id, authorization: `Bearer ${credentials.viewToken}` },
    { 'x-session-id': credentials.id, authorization: credentials.controlToken },
  ]) {
    const result = await request(handler, {
      method: 'POST',
      url: '/simulate',
      headers: { ...jsonHeaders, ...headers },
    });
    assert.equal(result.code, 401);
  }
  assert.deepEqual(calls, []);
});

test('HTTP: restringe orígenes y permite las cabeceras de sesión en el preflight', async () => {
  const { handler, calls } = setup();
  const blocked = await request(handler, { headers: { origin: 'https://otro.test' } });
  assert.equal(blocked.code, 403);
  const preflight = await request(handler, {
    method: 'OPTIONS',
    headers: { origin: 'http://127.0.0.1:3000' },
  });
  assert.equal(preflight.code, 204);
  assert.equal(preflight.headers['Access-Control-Allow-Origin'], 'http://127.0.0.1:3000');
  assert.match(preflight.headers['Access-Control-Allow-Headers'], /Authorization/);
  assert.match(preflight.headers['Access-Control-Allow-Headers'], /X-Session-Id/);
  assert.equal(preflight.headers.Vary, 'Origin');
  assert.deepEqual(calls, []);
});

test('HTTP: rechaza MIME incorrecto, JSON inválido y cuerpos demasiado grandes', async () => {
  const { send, calls } = setup();
  assert.equal((await send({ method: 'POST', url: '/connect' })).code, 415);
  assert.equal(
    (
      await send({
        method: 'POST',
        url: '/connect',
        headers: jsonHeaders,
        body: '{',
      })
    ).code,
    400,
  );
  const oversized = await send({
    method: 'POST',
    url: '/connect',
    headers: jsonHeaders,
    body: JSON.stringify({ username: 'a'.repeat(2049) }),
  });
  assert.equal(oversized.code, 413);
  assert.equal(oversized.input.destroyed, false);
  assert.deepEqual(calls, []);
});

test('HTTP: recompone UTF-8 cuando un carácter llega dividido entre paquetes', async () => {
  const { send, calls } = setup();
  const bytes = Buffer.from('{"username":"jairé"}');
  const split = bytes.indexOf(Buffer.from('é')) + 1;
  const result = await send({
    method: 'POST',
    url: '/connect',
    headers: jsonHeaders,
    chunks: [bytes.subarray(0, split), bytes.subarray(split)],
  });
  assert.equal(result.code, 200);
  assert.deepEqual(calls, [['connect', 'jairé']]);
});

test('HTTP: solo expone errores esperados y oculta los detalles del SDK', async () => {
  const expected = setup({
    async connect() {
      throw new RequestError('Conexion en curso.', 409);
    },
  });
  const result = await expected.send({
    method: 'POST',
    url: '/connect',
    headers: jsonHeaders,
    body: '{"username":"ari"}',
  });
  assert.equal(result.code, 409);
  assert.equal(result.data.error, 'Conexion en curso.');
  const provider = setup({
    async connect() {
      throw Object.assign(new Error('secret=private'), { status: 400 });
    },
  });
  const hidden = await provider.send({
    method: 'POST',
    url: '/connect',
    headers: jsonHeaders,
    body: '{"username":"ari"}',
  });
  assert.equal(hidden.code, 502);
  assert.ok(!hidden.body.includes('private'));
});

test('HTTP: rutas y métodos desconocidos devuelven 404; URL malformada devuelve 400', async () => {
  const { send } = setup();
  assert.equal((await send({ url: '/missing' })).code, 404);
  assert.equal((await send({ method: 'DELETE', url: '/status' })).code, 404);
  assert.equal((await send({ url: 'http://[' })).code, 400);
});
