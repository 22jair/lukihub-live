import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createAccountController } from '../src/live/account-controller.mjs';
import { createSessionRegistry } from '../src/live/session-registry.mjs';
import { createLiveSession } from '../src/live/session.mjs';
import { FakeConnector, deferred, gift } from './helpers.mjs';

function setup(factory = () => new FakeConnector()) {
  const connectors = [];
  const revoked = [];
  const sessions = createSessionRegistry({
    createSession: () =>
      createLiveSession({
        createConnector: async () => {
          const connector = factory();
          connectors.push(connector);
          return connector;
        },
      }),
  });
  const controller = createAccountController({
    sessions,
    revokeSources: (id) => revoked.push(id),
  });
  return { controller, sessions, revoked, connectors };
}

const account = () => ({ userId: randomUUID(), sessionId: randomUUID(), version: 1 });

test('Cuenta: otro login desconecta el proveedor anterior y revoca sus credenciales', async () => {
  const system = setup();
  const a = account();
  const old = await system.controller.execute({ action: 'session', account: a });
  await system.controller.execute({
    action: 'connect',
    account: a,
    username: 'old.streamer',
  });
  const b = { ...a, sessionId: randomUUID(), version: 2 };
  await system.controller.execute({ action: 'activate', account: b });
  assert.equal(system.connectors[0].disconnectCalls, 1);
  assert.ok(system.revoked.includes(old.id));
  assert.throws(() => system.sessions.authorizeView(old.id, old.viewToken), /Sesion/);
  await assert.rejects(
    system.controller.execute({ action: 'simulate', account: a }),
    /sesion de Live/,
  );
  const next = await system.controller.execute({ action: 'session', account: b });
  assert.notEqual(next.id, old.id);
  assert.equal(system.connectors.length, 1, 'Preparar una sesion no conecta TikTok');
  await system.sessions.close();
});

test('Cuenta: logout es idempotente y una peticion anterior no reactiva el LIVE', async () => {
  const system = setup();
  const a = account();
  await system.controller.execute({
    action: 'connect',
    account: a,
    username: 'streamer',
  });
  const inactive = { ...a, sessionId: null, version: 2 };
  await system.controller.execute({ action: 'deactivate', account: inactive });
  await system.controller.execute({ action: 'deactivate', account: inactive });
  assert.equal(system.connectors[0].disconnectCalls, 1);
  await assert.rejects(
    system.controller.execute({ action: 'session', account: a }),
    /sesion de Live/,
  );
  const next = { ...a, sessionId: randomUUID(), version: 3 };
  await system.controller.execute({
    action: 'connect',
    account: next,
    username: 'new.streamer',
  });
  await assert.rejects(
    system.controller.execute({ action: 'deactivate', account: inactive }),
    /sesion de Live/,
  );
  assert.equal(system.connectors[1].disconnectCalls, 0);
  await system.sessions.close();
});

test('Cuenta: revocar una conexion pendiente impide publicar sus resultados tardios', async () => {
  const wait = deferred();
  const system = setup(() => new FakeConnector({ onConnect: () => wait.promise }));
  const a = account();
  const credentials = await system.controller.execute({ action: 'session', account: a });
  const events = [];
  const unsubscribe = system.sessions.subscribe((id, event) =>
    events.push({ id, event }),
  );
  const connecting = system.controller.execute({
    action: 'connect',
    account: a,
    username: 'pending',
  });
  await new Promise(setImmediate);
  await system.controller.execute({
    action: 'deactivate',
    account: { ...a, sessionId: null, version: 2 },
  });
  system.connectors[0].emit('gift', gift);
  wait.resolve();
  await assert.rejects(connecting, /sesion de Live/);
  assert.equal(
    events.filter((x) => x.id === credentials.id && x.event.type === 'gift').length,
    0,
  );
  unsubscribe();
  await system.sessions.close();
});

test('Cuenta: dos usuarios quedan aislados y dos paneles vigentes comparten una sesion', async () => {
  const system = setup();
  const a = account(),
    b = account();
  const [first, second] = await Promise.all([
    system.controller.execute({ action: 'session', account: a }),
    system.controller.execute({ action: 'session', account: a }),
  ]);
  assert.equal(first.id, second.id);
  const other = await system.controller.execute({ action: 'session', account: b });
  assert.notEqual(first.id, other.id);
  await system.controller.execute({
    action: 'deactivate',
    account: { ...a, sessionId: null, version: 2 },
  });
  assert.doesNotThrow(() => system.sessions.authorizeView(other.id, other.viewToken));
  await system.sessions.close();
});
