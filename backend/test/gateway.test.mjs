import test from 'node:test';
import assert from 'node:assert/strict';
import { createEventsGateway } from '../src/realtime/events-gateway.mjs';
import { createSessionRegistry } from '../src/live/session-registry.mjs';
import { createLiveSession } from '../src/live/session.mjs';
import {
  FakeHttpServer,
  FakeSocketServer,
  FakeSocket,
  fakeTimers,
  gift,
} from './helpers.mjs';

function setup() {
  const httpServer = new FakeHttpServer();
  const socketServer = new FakeSocketServer();
  const timers = fakeTimers();
  const sessions = createSessionRegistry({
    createSession: () =>
      createLiveSession({
        createConnector: async () => {
          throw new Error('unused');
        },
      }),
  });
  const credentials = sessions.create();
  const entry = sessions.authorizeView(credentials.id, credentials.viewToken);
  const gateway = createEventsGateway({
    httpServer,
    socketServer,
    timers,
    sessions,
    allowedOrigins: new Set(['http://127.0.0.1:3000']),
    heartbeatMs: 30000,
    maxBufferedBytes: 1024,
  });
  const url = `/events?session=${credentials.id}&token=${credentials.viewToken}`;
  const accept = (client = new FakeSocket()) => socketServer.accept(client, entry);

  return {
    httpServer,
    socketServer,
    timers,
    gateway,
    sessions,
    credentials,
    entry,
    url,
    accept,
  };
}

test('WebSocket: valida origen, ruta, sesión y clave de fuente antes de aceptar', async () => {
  const system = setup();
  for (const [url, origin] of [
    ['/otro', undefined],
    ['http://[', undefined],
  ]) {
    const transport = {
      destroy() {
        this.destroyed = true;
      },
    };
    system.httpServer.emit(
      'upgrade',
      { url, headers: { origin } },
      transport,
      Buffer.alloc(0),
    );
    assert.equal(transport.destroyed, true);
  }
  system.httpServer.emit(
    'upgrade',
    {
      url: system.url,
      headers: { origin: 'http://127.0.0.1:3000' },
    },
    {},
    Buffer.alloc(0),
  );
  assert.deepEqual(system.socketServer.lastClient.messages, [
    system.entry.session.status,
    system.entry.session.jarState,
  ]);
  await system.gateway.close();
  await system.sessions.close();
});

test('WebSocket: publica únicamente a los clientes de la sesión indicada', async () => {
  const system = setup();
  const own = system.accept();
  const second = system.sessions.create();
  const otherEntry = system.sessions.authorizeView(second.id, second.viewToken);
  const other = system.socketServer.accept(new FakeSocket(), otherEntry);
  system.gateway.publish(system.credentials.id, gift);

  assert.deepEqual(own.messages.at(-1), gift);
  assert.equal(other.messages.length, 2);
  assert.equal(other.messages[0].type, 'status');
  await system.gateway.close();
  await system.sessions.close();
});

test('WebSocket: replay=0 no calcula ni envia historial y no vacia otras fuentes', async () => {
  const system = setup();
  const existing = system.accept();
  Object.defineProperty(system.entry.session, 'jarState', {
    get() {
      throw new Error('No debe reconstruirse el acumulado');
    },
  });
  system.httpServer.emit(
    'upgrade',
    {
      url: system.url + '&replay=0',
      headers: { origin: 'null' },
    },
    {},
    Buffer.alloc(0),
  );
  const fresh = system.socketServer.lastClient;
  assert.deepEqual(fresh.messages, [system.entry.session.status]);
  assert.equal(existing.messages.length, 2);
  system.gateway.publish(system.credentials.id, gift);
  assert.deepEqual(fresh.messages.at(-1), gift);
  assert.deepEqual(existing.messages.at(-1), gift);
  const clear = { type: 'jar-state', gifts: [] };
  system.gateway.publish(system.credentials.id, clear);
  assert.deepEqual(fresh.messages.at(-1), clear);
  system.gateway.revoke(system.credentials.id);
  assert.equal(fresh.closeCode, 4401);
  assert.equal(existing.closeCode, 4401);
  await system.gateway.close();
  await system.sessions.close();
});

test('WebSocket: clientes lentos o con errores no bloquean a los demás', async () => {
  const system = setup();
  const broken = system.accept();
  const slow = system.accept();
  const healthy = system.accept();
  broken.failSend = true;
  slow.bufferedAmount = 1025;
  system.gateway.publish(system.credentials.id, gift);
  assert.equal(broken.terminated, true);
  assert.equal(slow.closeCode, 1013);
  assert.deepEqual(healthy.messages.at(-1), gift);
  await system.gateway.close();
  await system.sessions.close();
});

test('WebSocket: heartbeat conserva clientes activos y elimina los que no responden', async () => {
  const system = setup();
  const active = system.accept();
  const silent = system.accept();
  system.timers.tick();
  assert.equal(active.pings, 1);
  active.emit('pong');
  system.timers.tick();
  assert.equal(active.terminated, false);
  assert.equal(silent.terminated, true);
  await system.gateway.close();
  await system.sessions.close();
});

test('WebSocket: cerrar es idempotente y elimina timers y listeners', async () => {
  const system = setup();
  const client = system.accept();
  const first = system.gateway.close();
  assert.equal(first, system.gateway.close());
  await first;
  assert.equal(client.terminated, true);
  assert.equal(system.timers.intervals.size, 0);
  assert.equal(system.httpServer.listenerCount('upgrade'), 0);
  assert.equal(system.socketServer.listenerCount('connection'), 0);
  assert.equal(system.socketServer.closeCalls, 1);
  const count = client.messages.length;
  system.gateway.publish(system.credentials.id, gift);
  assert.equal(client.messages.length, count);
  await system.sessions.close();
});

test('WebSocket: admite origen opaco solo con clave de lectura y explica enlaces vencidos', async () => {
  const system = setup();
  system.httpServer.emit(
    'upgrade',
    {
      url: system.url,
      headers: { origin: 'null' },
    },
    {},
    Buffer.alloc(0),
  );
  const viewer = system.socketServer.lastClient;
  assert.equal(viewer.messages[0].type, 'status');
  assert.equal(viewer.messages[1].type, 'jar-state');

  system.httpServer.emit(
    'upgrade',
    {
      url: system.url,
      headers: { origin: 'https://otro.test' },
    },
    {},
    Buffer.alloc(0),
  );
  assert.equal(system.socketServer.lastClient.closeCode, 4403);
  assert.deepEqual(system.socketServer.lastClient.messages, []);

  for (const url of ['/events', `/events?session=${system.credentials.id}&token=wrong`]) {
    system.httpServer.emit(
      'upgrade',
      { url, headers: { origin: 'null' } },
      {},
      Buffer.alloc(0),
    );
    assert.equal(system.socketServer.lastClient.closeCode, 4401);
    assert.deepEqual(system.socketServer.lastClient.messages, []);
  }
  await system.gateway.close();
  await system.sessions.close();
});
