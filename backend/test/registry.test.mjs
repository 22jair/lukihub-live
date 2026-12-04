import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionRegistry } from '../src/live/session-registry.mjs';
import { createLiveSession } from '../src/live/session.mjs';
import { FakeConnector, gift } from './helpers.mjs';

function setup(options = {}) {
  const connectors = [];
  const sessions = createSessionRegistry({
    createSession: () =>
      createLiveSession({
        createConnector: async () => {
          const connector = new FakeConnector();
          connectors.push(connector);
          return connector;
        },
      }),
    ...options,
  });

  return { sessions, connectors };
}

test('Registro: cada sesión tiene credenciales independientes y publica con su identidad', async () => {
  const { sessions } = setup();
  const first = sessions.create();
  const second = sessions.create();
  const received = [];
  sessions.subscribe((id, event) => received.push({ id, event }));

  assert.notEqual(first.id, second.id);
  assert.notEqual(first.controlToken, second.controlToken);
  assert.notEqual(first.controlToken, first.viewToken);
  const firstEntry = sessions.authorizeControl(first.id, first.controlToken);
  const secondEntry = sessions.authorizeControl(second.id, second.controlToken);
  firstEntry.session.simulate();

  assert.equal(received.length, 1);
  assert.equal(received[0].id, first.id);
  assert.equal(secondEntry.session.status.state, 'disconnected');
  await sessions.close();
});

test('Registro: una clave de fuente no controla sesiones ni autoriza a otra sesión', async () => {
  const { sessions } = setup();
  const first = sessions.create();
  const second = sessions.create();

  assert.throws(() => sessions.authorizeControl(first.id, first.viewToken), {
    status: 401,
  });
  assert.throws(() => sessions.authorizeControl(second.id, first.controlToken), {
    status: 401,
  });
  assert.throws(() => sessions.authorizeView(second.id, first.viewToken), {
    status: 401,
  });
  assert.throws(() => sessions.authorizeView(first.id, first.controlToken), {
    status: 401,
  });
  assert.throws(() => sessions.authorizeControl(first.id), { status: 401 });
  assert.throws(() => sessions.authorizeControl('missing', first.controlToken), {
    status: 401,
  });
  await sessions.close();
});

test('Registro: conserva fuentes activas y desconecta las sesiones abandonadas al vencer', async () => {
  let now = 0;
  const { sessions, connectors } = setup({ now: () => now, idleTtlMs: 100 });
  const credentials = sessions.create();
  const entry = sessions.authorizeControl(credentials.id, credentials.controlToken);
  await entry.session.connect('ari');
  const release = sessions.retain(credentials.id);

  now = 500;
  await sessions.prune();
  assert.equal(connectors[0].disconnectCalls, 0);
  release();
  release();
  now = 599;
  await sessions.prune();
  assert.equal(connectors[0].disconnectCalls, 0);
  now = 600;
  await sessions.prune();
  assert.equal(connectors[0].disconnectCalls, 1);
  assert.throws(() => sessions.authorizeView(credentials.id, credentials.viewToken), {
    status: 401,
  });
  await sessions.close();
});

test('Registro: aplica límite, rechaza sesiones vencidas y libera espacio', async () => {
  let now = 0;
  const { sessions } = setup({ now: () => now, idleTtlMs: 100, maxSessions: 1 });
  const first = sessions.create();
  assert.throws(() => sessions.create(), { status: 429 });

  now = 100;
  assert.throws(() => sessions.authorizeControl(first.id, first.controlToken), {
    status: 401,
  });
  await sessions.prune();
  assert.notEqual(sessions.create().id, first.id);
  await sessions.close();
});

test('Registro: un cierre fallido no impide liberar las otras sesiones', async () => {
  const connectors = [];
  const { sessions } = setup({
    createSession: () =>
      createLiveSession({
        createConnector: async () => {
          const connector = new FakeConnector({
            onDisconnect: () => {
              if (connectors.indexOf(connector) === 0) throw new Error('provider failed');
            },
          });
          connectors.push(connector);
          return connector;
        },
      }),
  });
  const first = sessions.create();
  const second = sessions.create();
  await sessions.authorizeControl(first.id, first.controlToken).session.connect('ari');
  await sessions.authorizeControl(second.id, second.controlToken).session.connect('otro');
  const received = [];
  sessions.subscribe((id, event) => received.push({ id, event }));

  const closing = sessions.close();
  assert.equal(sessions.close(), closing);
  await assert.rejects(closing, AggregateError);
  assert.deepEqual(
    connectors.map((connector) => connector.disconnectCalls),
    [1, 1],
  );
  connectors[1].emit('gift', gift);
  assert.equal(received.length, 0);
  assert.throws(() => sessions.create(), { status: 503 });
});
