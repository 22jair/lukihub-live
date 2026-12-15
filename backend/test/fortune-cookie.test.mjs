import test from 'node:test';
import assert from 'node:assert/strict';
import { FortuneQueue } from '../../web/public/overlays/fortune-cookie/queue.mjs';
import { defaultFortuneSettings } from '../../web/public/overlays/fortune-cookie/model.mjs';
import { createGiftNormalizer } from '../src/tiktok/normalize-gift.mjs';

const settings = {
  ...defaultFortuneSettings,
  gift: { id: '5879', name: 'Doughnut' },
  categories: ['amor'],
};
function clock() {
  let now = 0,
    nextId = 0;
  const timers = new Map();
  return {
    now: () => now,
    timers: {
      setTimeout(callback, delay) {
        const id = ++nextId;
        timers.set(id, { at: now + delay, callback });
        return id;
      },
      clearTimeout(id) {
        timers.delete(id);
      },
    },
    tick(ms) {
      const target = now + ms;
      for (;;) {
        const entry = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
        if (!entry || entry[1].at > target) {
          break;
        }
        now = entry[1].at;
        timers.delete(entry[0]);
        entry[1].callback();
      }
      now = target;
    },
    count: () => timers.size,
  };
}
function fixture() {
  const time = clock();
  let id = 0;
  const queue = new FortuneQueue({ ...time, id: () => String(++id) });
  queue.configure(settings, 1);
  return {
    queue,
    time,
    gift: (user, count) =>
      queue.enqueue({ giftId: '5879', name: 'Doughnut', user, count, id: user + count }),
  };
}

test('Galleta: Doughnut activa por nombre aunque cambie el ID, sin depender del precio', () => {
  const { queue } = fixture();
  const gift = {
    giftId: '9999',
    name: '  dOuGhNuT  ',
    user: 'Pepito',
    count: 2,
    id: 'a',
  };
  assert.equal(queue.enqueue(gift), true);
  assert.equal(queue.state.pending, 2);
  assert.equal(queue.enqueue({ ...gift, giftId: '5655', name: 'Rose' }), false);
  assert.equal(queue.enqueue({ ...gift, name: undefined }), false);
  assert.equal(queue.state.pending, 2);
});

test('Galleta: el ID guardado funciona sin nombre y con una etiqueta anterior', () => {
  const { queue } = fixture();
  queue.configure({ ...settings, gift: { id: '5879', name: 'Donita' } });
  assert.equal(
    queue.enqueue({ giftId: '5879', user: 'Pepito', count: 5, id: 'a' }),
    true,
  );
  assert.equal(queue.state.pending, 5);
  assert.equal(
    queue.enqueue({ giftId: '5879', name: 'Doughnut', user: 'Ana', count: 2, id: 'b' }),
    true,
  );
  assert.equal(
    queue.enqueue({ giftId: '5655', name: 'Rose', user: 'Otra', count: 1, id: 'c' }),
    false,
  );
  assert.equal(queue.state.pending, 7);
});

test('Galleta: 5 donitas y otras 2 conservan siete turnos alternados de 20 segundos', () => {
  const { queue, time, gift } = fixture();
  const release = queue.retain();
  gift('Pepito', 5);
  gift('Ana', 2);
  assert.equal(queue.state.pending, 6);
  const users = [],
    phrases = [];
  while (queue.state.active) {
    const active = queue.state.active;
    users.push(active.user);
    phrases.push(active.phrase.id);
    assert.equal(active.phase, 'opening');
    time.tick(1300);
    assert.equal(queue.state.active.phase, 'revealed');
    time.tick(19999);
    assert.equal(queue.state.active.id, active.id);
    time.tick(1);
  }
  assert.deepEqual(users, [
    'Pepito',
    'Ana',
    'Pepito',
    'Ana',
    'Pepito',
    'Pepito',
    'Pepito',
  ]);
  assert.equal(new Set(phrases).size, 7);
  assert.equal(queue.state.pending, 0);
  assert.equal(time.count(), 0);
  release();
});

test('Galleta: cerrar todas las fuentes pausa y recargar conserva la lectura y los pendientes', () => {
  const { queue, time, gift } = fixture();
  const releaseA = queue.retain(),
    releaseB = queue.retain();
  gift('Pepito', 10000);
  time.tick(1300 + 5000);
  const id = queue.state.active.id;
  releaseA();
  assert.equal(time.count(), 1, 'La lectura sigue activa mientras quede otra fuente');
  releaseB();
  assert.equal(queue.state.pending, 9999);
  assert.equal(time.count(), 0);
  time.tick(60000);
  assert.equal(queue.state.active.id, id);
  assert.equal(queue.state.active.remainingMs, 15000);
  const resume = queue.retain();
  time.tick(14999);
  assert.equal(queue.state.active.id, id);
  time.tick(1);
  assert.notEqual(queue.state.active.id, id);
  assert.equal(queue.state.pending, 9998);
  resume();
  queue.clear();
  assert.equal(time.count(), 0);
});

test('Galleta: espera sin lectores, filtra el nombre y no borra pendientes al cambiar la regla', () => {
  const { queue, time, gift } = fixture();
  assert.equal(
    queue.enqueue({ giftId: '5655', name: 'Rose', user: 'X', count: 1, id: 'x' }),
    false,
  );
  gift('Pepito', 2);
  assert.equal(queue.state.active, null);
  assert.equal(queue.state.pending, 2);
  assert.equal(time.count(), 0);
  queue.configure({ ...settings, gift: null }, 2);
  queue.configure(settings, 1);
  assert.equal(gift('Otra', 1), false);
  const release = queue.retain();
  assert.equal(queue.state.active.user, 'Pepito');
  time.tick(21300 * 2);
  assert.equal(queue.state.active, null);
  assert.equal(queue.state.pending, 0);
  release();
});

test('Galleta: incrementos de combo no dependen de repeatEnd ni cuentan duplicados o retrocesos', () => {
  const normalize = createGiftNormalizer({ incremental: true });
  const base = {
    giftId: '5879',
    giftType: 1,
    groupId: 'combo-1',
    user: { uniqueId: 'Pepito' },
  };
  const counts = [1, 2, 5, 5, 3]
    .map((repeatCount) => normalize({ ...base, repeatCount, repeatEnd: false }))
    .filter(Boolean)
    .map((gift) => gift.count);
  assert.deepEqual(counts, [1, 1, 3]);
  assert.equal(normalize({ ...base, repeatCount: 5, repeatEnd: true }), null);
  assert.equal(
    normalize({ ...base, groupId: 'combo-2', repeatCount: 2, repeatEnd: true }).count,
    2,
  );
});

test('Galleta: normalizar incrementos no lee las imágenes del regalo', () => {
  const normalize = createGiftNormalizer({ incremental: true });
  const gift = normalize({
    giftId: 5879,
    giftType: 2,
    msgId: '1',
    giftName: 'Doughnut',
    get giftPictureUrl() {
      throw new Error('La galleta no utiliza imágenes del regalo');
    },
  });
  assert.equal(gift.name, 'Doughnut');
  assert.equal(Object.hasOwn(gift, 'imageUrl'), false);
});

test(
  'Galleta LIVE: una conexión, fuentes aisladas, recarga y nuevo login conservan pendientes',
  { timeout: 10000 },
  async (t) => {
    const { createApplication } = await import('../src/app.mjs');
    const { createControlHeaders } = await import('../src/security/control-proof.mjs');
    const { WebSocket, WebSocketServer } = await import('ws');
    const { randomUUID } = await import('node:crypto');
    let handlers,
      connections = 0;
    const secret = 'f'.repeat(64);
    const app = createApplication({
      config: {
        host: '127.0.0.1',
        port: 0,
        webOrigin: 'http://localhost:3000',
        allowedOrigins: new Set(['http://localhost:3000']),
        controlSecret: secret,
        maxBodyBytes: 2048,
        maxBufferedBytes: 1000000,
        heartbeatMs: 60000,
      },
      createSocketServer: (options) => new WebSocketServer(options),
      createConnector: async () => ({
        subscribe(value) {
          handlers = value;
          return () => {};
        },
        async connect() {
          connections++;
          return { creatorId: 'creator', roomId: 'room' };
        },
        async disconnect() {},
      }),
    });
    t.after(() => app.close());
    const address = await app.start();
    const origin = `http://127.0.0.1:${address.port}`;
    async function control(body) {
      const response = await fetch(origin + '/control', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...createControlHeaders(secret, body),
        },
        body: JSON.stringify(body),
      });
      assert.equal(response.status, 200);
      return response.json();
    }
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (url, options) =>
      String(url).includes('/api/internal/live-ended')
        ? Promise.resolve(new Response(null, { status: 204 }))
        : originalFetch(url, options);
    t.after(() => {
      globalThis.fetch = originalFetch;
    });
    const account = { userId: randomUUID(), sessionId: randomUUID(), version: 1 };
    const other = { userId: randomUUID(), sessionId: randomUUID(), version: 1 };
    const credentials = await control({ action: 'session', account });
    const foreign = await control({ action: 'session', account: other });
    await control({
      action: 'fortune-settings',
      account,
      payload: { settings, revision: 1 },
    });
    await control({ action: 'connect', account, username: 'streamer' });
    assert.equal(connections, 1);
    const clients = [];
    async function open(credentials, channel) {
      const socket = new WebSocket(
        origin.replace('http:', 'ws:') +
          '/events?' +
          new URLSearchParams({
            session: credentials.id,
            token: credentials.viewToken,
            channel,
            replay: '0',
          }),
      );
      clients.push(socket);
      const messages = [];
      socket.on('message', (data) => messages.push(JSON.parse(data)));
      await new Promise((resolve, reject) => {
        socket.once('message', resolve);
        socket.once('error', reject);
      });
      return { socket, messages };
    }
    t.after(() => clients.forEach((socket) => socket.terminate()));
    const source = await open(credentials, 'fortune');
    assert.equal(source.messages.length, 1, 'Una sola instantánea inicial por fuente');
    const jar = await open(credentials, 'view');
    const isolated = await open(foreign, 'fortune');
    const wait = (socket, predicate) =>
      new Promise((resolve) => {
        const handler = (data) => {
          const state = JSON.parse(data);
          if (predicate(state)) {
            socket.off('message', handler);
            resolve(state);
          }
        };
        socket.on('message', handler);
      });
    const next = wait(source.socket, (state) => state.pending === 6);
    handlers.giftIncrement({
      giftId: '5879',
      name: 'Doughnut',
      user: 'Pepito',
      count: 5,
      id: 'a',
    });
    handlers.giftIncrement({
      giftId: '5879',
      name: 'Doughnut',
      user: 'Ana',
      count: 2,
      id: 'b',
    });
    const state = await next;
    assert.equal(state.active.user, 'Pepito');
    assert.equal(
      jar.messages.some((message) => message.type === 'fortune-state'),
      false,
    );
    assert.equal(
      isolated.messages.some((message) => message.active),
      false,
    );
    const closed = new Promise((resolve) => source.socket.once('close', resolve));
    source.socket.close();
    await closed;
    const reloaded = await open(credentials, 'fortune');
    assert.equal(reloaded.messages.at(-1).active.id, state.active.id);
    assert.equal(reloaded.messages.at(-1).pending, 6);
    const revoked = new Promise((resolve) => reloaded.socket.once('close', resolve));
    await control({
      action: 'deactivate',
      account: { ...account, sessionId: null, version: 2 },
    });
    await revoked;
    const current = { ...account, sessionId: randomUUID(), version: 3 };
    const fresh = await control({ action: 'session', account: current });
    const resumed = await open(fresh, 'fortune');
    assert.equal(resumed.messages.at(-1).active.id, state.active.id);
    assert.equal(resumed.messages.at(-1).pending, 6);
    assert.equal(connections, 1, 'Las fuentes no crean otra conexión a TikTok');
  },
);

test('Galleta LIVE: sin OBS no expira la conexión mientras captura regalos o conserva pendientes', async () => {
  const { createSessionRegistry } = await import('../src/live/session-registry.mjs');
  const { createLiveSession } = await import('../src/live/session.mjs');
  let now = 0;
  const registry = createSessionRegistry({
    now: () => now,
    idleTtlMs: 1000,
    createSession: () =>
      createLiveSession({
        now: () => now,
        createConnector: async () => ({
          subscribe: () => () => {},
          connect: async () => ({}),
          disconnect: async () => {},
        }),
      }),
  });
  const credentials = registry.create();
  const { session } = registry.authorizeControl(credentials.id, credentials.controlToken);
  session.fortune.configure(settings, 0);
  await session.connect('streamer');
  now = 2000;
  await registry.prune();
  assert.equal(
    registry.authorizeView(credentials.id, credentials.viewToken).session.status.state,
    'connected',
  );
  session.fortune.enqueue({
    giftId: '5879',
    name: 'Doughnut',
    user: 'Pepito',
    count: 2,
    id: 'pending',
  });
  await session.disconnect();
  now += 2000;
  await registry.prune();
  assert.equal(
    registry.authorizeView(credentials.id, credentials.viewToken).session.fortune.state
      .pending,
    2,
  );
  session.fortune.clear();
  now += 2000;
  await registry.prune();
  assert.throws(() => registry.authorizeView(credentials.id, credentials.viewToken));
  await registry.close();
});
