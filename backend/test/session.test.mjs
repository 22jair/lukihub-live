import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveSession } from '../src/live/session.mjs';
import { deferred, FakeConnector, gift } from './helpers.mjs';

test('Sesion: escucha antes de conectar y libera la conexion anterior', async () => {
  const events = [],
    connectors = [];
  const session = createLiveSession({
    createConnector: async () => {
      const connector = new FakeConnector({
        onConnect: (self) => self.emit('gift', gift),
      });
      connectors.push(connector);
      return connector;
    },
  });
  const unsubscribe = session.subscribe((event) => events.push(event));
  await session.connect('@ari.23ff');
  assert.equal(session.status.state, 'connected');
  assert.equal(session.status.username, 'ari.23ff');
  assert.equal(events.filter((event) => event.type === 'gift').length, 1);
  await session.connect('otro');
  assert.equal(connectors[0].disconnectCalls, 1);
  connectors[0].emit('gift', gift);
  assert.equal(events.filter((event) => event.type === 'gift').length, 2);
  await session.disconnect();
  assert.equal(connectors[1].disconnectCalls, 1);
  assert.equal(session.status.state, 'disconnected');
  unsubscribe();
  const count = events.length;
  session.simulate();
  assert.equal(events.length, count);
});

test('Sesion: notifica al servidor web cuando TikTok termina el LIVE', async () => {
  let ended = 0;
  const connector = new FakeConnector();
  const session = createLiveSession({
    createConnector: async () => connector,
    onEnded: () => {
      ended++;
    },
  });
  await session.connect('ari');
  connector.emit('ended');
  await new Promise(setImmediate);
  assert.equal(ended, 1);
});

test('Sesion: notifica al servidor web cuando el usuario desconecta el LIVE', async () => {
  let disconnected = 0;
  const connector = new FakeConnector();
  const session = createLiveSession({
    createConnector: async () => connector,
    onDisconnect: () => {
      disconnected++;
    },
  });
  await session.connect('ari');
  await session.disconnect();
  assert.equal(disconnected, 1);
});

test('Sesion: cada intento LIVE cancela su propia cola al reconectar', async () => {
  const attempts = [];
  const session = createLiveSession({
    createConnector: async () => new FakeConnector(),
    onDisconnect: (attemptId) => attempts.push(attemptId),
  });
  await session.connect('ari');
  await session.disconnect();
  await session.connect('ari');
  await session.disconnect();
  assert.equal(attempts.length, 2);
  assert.match(attempts[0], /^[a-f0-9-]{36}$/);
  assert.notEqual(attempts[0], attempts[1]);
});

test('Sesion: un fallo permite reintentar y no se expone el error del proveedor', async () => {
  let fail = true;
  const connectors = [];
  const session = createLiveSession({
    createConnector: async () => {
      const connector = new FakeConnector({
        onConnect: () => {
          if (fail) {
            throw new Error('provider secret');
          }
        },
      });
      connectors.push(connector);
      return connector;
    },
  });
  await assert.rejects(session.connect('ari'), /provider secret/);
  assert.equal(session.status.state, 'error');
  assert.equal(session.status.error, undefined);
  assert.equal(connectors[0].disconnectCalls, 1);
  fail = false;
  await session.connect('ari');
  assert.equal(session.status.state, 'connected');
  await session.disconnect();
});

test('Sesion: cancelar una carga pendiente permite iniciar otra inmediatamente', async () => {
  const pendingFactory = deferred();
  const old = new FakeConnector(),
    fresh = new FakeConnector();
  const session = createLiveSession({
    createConnector: (username) =>
      username === 'ari' ? pendingFactory.promise : Promise.resolve(fresh),
  });
  const pending = session.connect('ari');
  await new Promise(setImmediate);
  await assert.rejects(session.connect('otro'), { status: 409 });
  await session.disconnect();
  await session.connect('nuevo');
  pendingFactory.resolve(old);
  await pending;
  assert.equal(old.disconnectCalls, 1);
  assert.equal(old.connectCalls, 0);
  assert.equal(session.status.username, 'nuevo');
  assert.equal(session.status.state, 'connected');
  await session.disconnect();
});

test('Sesion: el rechazo tardio de un intento cancelado no pisa la nueva conexion', async () => {
  const handshake = deferred();
  const old = new FakeConnector({ onConnect: () => handshake.promise });
  const session = createLiveSession({
    createConnector: async (username) => (username === 'ari' ? old : new FakeConnector()),
  });
  const pending = session.connect('ari');
  await new Promise(setImmediate);
  await session.disconnect();
  await session.connect('nuevo');
  handshake.reject(new Error('late failure'));
  await pending;
  assert.equal(old.disconnectCalls, 1);
  assert.deepEqual(session.status, {
    type: 'status',
    state: 'connected',
    username: 'nuevo',
  });
  await session.disconnect();
});

test('Sesion: una desconexion durante el handshake no termina marcada como conectada', async () => {
  const connector = new FakeConnector({ onConnect: (self) => self.emit('disconnected') });
  const events = [];
  const session = createLiveSession({ createConnector: async () => connector });
  session.subscribe((event) => events.push(event));
  await session.connect('ari');
  assert.equal(session.status.state, 'disconnected');
  connector.emit('gift', gift);
  assert.equal(events.filter((event) => event.type === 'gift').length, 0);
  await session.disconnect();
});

test('Sesion: conserva los errores de conexion y de limpieza para diagnosticarlos', async () => {
  const connector = new FakeConnector({
    onConnect: () => {
      throw new Error('connect failed');
    },
    onDisconnect: () => {
      throw new Error('close failed');
    },
  });
  const session = createLiveSession({ createConnector: async () => connector });
  await assert.rejects(
    session.connect('ari'),
    (error) => error instanceof AggregateError && error.errors.length === 2,
  );
  assert.equal(session.status.state, 'error');
});

test('Sesion: valida usuarios y simula sin cargar el proveedor', async () => {
  const session = createLiveSession({
    createConnector: () => {
      throw new Error('No debe ejecutarse');
    },
  });
  await assert.rejects(session.connect('https://ejemplo.test'), { status: 400 });
  const a = session.simulate(),
    b = session.simulate();
  assert.notEqual(a.id, b.id);
  assert.equal(a.count, 1);
  assert.equal(b.count, 1);
});
