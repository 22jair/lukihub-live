import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestHandler } from '../src/http/request-handler.mjs';
import { createControlHeaders } from '../src/security/control-proof.mjs';
import { RequestError } from '../src/errors.mjs';
import { request } from './helpers.mjs';

const secret = 'a'.repeat(64);
const allowedOrigins = new Set(['http://127.0.0.1:3000']);
const payload = {
  action: 'session',
  account: {
    userId: '12345678-1234-4234-8234-123456789abc',
    sessionId: '12345678-1234-4234-8234-123456789abd',
    version: 1,
  },
};

function setup(execute = async (body) => body) {
  const calls = [];
  const handler = createRequestHandler({
    accounts: {
      execute: async (body) => {
        calls.push(body);
        return execute(body);
      },
    },
    controlSecret: secret,
    allowedOrigins,
    maxBodyBytes: 2048,
  });
  const send = (overrides = {}) =>
    request(handler, {
      method: 'POST',
      url: '/control',
      body: JSON.stringify(payload),
      ...overrides,
      headers: {
        'content-type': 'application/json',
        ...createControlHeaders(secret, payload),
        ...overrides.headers,
      },
    });
  return { handler, send, calls };
}

test('HTTP: solo acepta controles firmados por Next y no expone las antiguas rutas', async () => {
  const { send, calls } = setup();
  const result = await send();
  assert.equal(result.code, 200);
  assert.deepEqual(result.data, payload);
  for (const url of ['/sessions', '/connect', '/disconnect', '/simulate', '/status']) {
    assert.equal((await send({ url })).code, 404);
  }
  assert.equal(
    (
      await send({
        headers: { 'x-live-signature': '', authorization: 'Bearer old-control-token' },
      })
    ).code,
    401,
  );
  assert.equal(calls.length, 1);
});

test('HTTP: rechaza firmas alteradas, cuerpos modificados y pruebas vencidas', async () => {
  const { send, calls } = setup();
  assert.equal(
    (await send({ headers: createControlHeaders('b'.repeat(64), payload) })).code,
    401,
  );
  assert.equal(
    (await send({ body: JSON.stringify({ ...payload, action: 'connect' }) })).code,
    401,
  );
  assert.equal(
    (await send({ headers: createControlHeaders(secret, payload, Date.now() - 60_000) }))
      .code,
    401,
  );
  assert.equal((await send({ headers: { 'x-live-signature': 'wrong' } })).code, 401);
  assert.equal(calls.length, 0);
});

test('HTTP: limita JSON y valida formatos antes de ejecutar una accion', async () => {
  const { send, calls } = setup();
  assert.equal((await send({ headers: { 'content-type': 'text/plain' } })).code, 415);
  assert.equal((await send({ body: '{' })).code, 400);
  assert.equal((await send({ body: 'null' })).code, 400);
  assert.equal((await send({ body: '[]' })).code, 400);
  assert.equal((await send({ body: 'x'.repeat(2049) })).code, 413);
  assert.equal(calls.length, 0);
});

test('HTTP: conserva CORS y cabeceras privadas sin conceder control a otros origenes', async () => {
  const { send } = setup();
  const result = await send({ headers: { origin: 'http://127.0.0.1:3000' } });
  assert.equal(result.headers['Cache-Control'], 'no-store');
  assert.equal(result.headers['Access-Control-Allow-Origin'], 'http://127.0.0.1:3000');
  assert.equal(
    (await send({ headers: { origin: 'https://foreign.example' } })).code,
    403,
  );
  assert.equal((await send({ method: 'GET' })).code, 404);
  assert.equal((await send({ method: 'OPTIONS' })).code, 204);
});

test('HTTP: traduce errores esperados y oculta detalles privados del proveedor', async () => {
  const expected = setup(async () => {
    throw new RequestError('Conexion en curso.', 409);
  });
  assert.equal((await expected.send()).code, 409);
  const unexpected = setup(async () => {
    throw new Error('private provider secret');
  });
  const result = await unexpected.send();
  assert.equal(result.code, 502);
  assert.doesNotMatch(JSON.stringify(result.data), /private provider secret/);
});
