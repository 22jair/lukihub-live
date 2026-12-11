const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createModuleLoader } = require('./load-typescript.cjs');

const liveRoot = '../src/features/live/';
const credentials = {
  id: '12345678-1234-1234-1234-123456789abc',
  controlToken: 'a'.repeat(64),
  viewToken: 'b'.repeat(64),
};

function createTransport() {
  const sockets = [];
  const timers = new Map();
  const delays = [];
  let timerId = 0;

  class Socket {
    constructor(url) {
      this.url = url;
      sockets.push(this);
    }

    close() {
      this.closed = true;
    }
  }

  const loader = createModuleLoader({
    WebSocket: Socket,
    setTimeout(callback, delay) {
      const id = ++timerId;
      timers.set(id, callback);
      delays.push(delay);
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  });
  const { subscribeToLiveStatus } = loader.load(liveRoot + 'status-connection.ts');
  const statuses = [];
  const connections = [];
  const unsubscribe = subscribeToLiveStatus('ws://127.0.0.1:4100/events', {
    onStatus: (status) => statuses.push(status),
    onConnection: (connection) => connections.push(connection),
  });

  function retry() {
    assert.equal(timers.size, 1);
    const [id, callback] = timers.entries().next().value;
    timers.delete(id);
    callback();
  }

  return { sockets, timers, delays, statuses, connections, unsubscribe, retry };
}

test('El límite del WebSocket rechaza paquetes ajenos y estados incompletos', () => {
  const { load } = createModuleLoader();
  const { parseLiveStatus, describeLiveStatus } = load(liveRoot + 'protocol.ts');

  for (const invalid of [
    null,
    'connected',
    {},
    { type: 'gift' },
    { type: 'status', state: 'unknown', username: '' },
    { type: 'status', state: 'connected', username: 23 },
  ]) {
    assert.equal(parseLiveStatus(invalid), null);
  }

  const status = parseLiveStatus({
    type: 'status',
    state: 'connected',
    username: 'ari.23ff',
  });
  assert.equal(describeLiveStatus('connected', status), 'Conectado · @ari.23ff');
  assert.match(describeLiveStatus('disconnected', status), /Backend desconectado/);
});

test('La suscripción recibe estados y libera su socket al desmontar', () => {
  const transport = createTransport();
  const socket = transport.sockets[0];
  socket.onopen();
  socket.onmessage({ data: 'JSON roto' });
  socket.onmessage({ data: JSON.stringify({ type: 'gift', count: 1 }) });
  socket.onmessage({
    data: JSON.stringify({ type: 'status', state: 'connected', username: 'ari.23ff' }),
  });

  assert.deepEqual(transport.connections, ['connecting', 'connected']);
  assert.equal(transport.statuses.length, 1);
  assert.equal(transport.statuses[0].username, 'ari.23ff');

  const lateMessage = socket.onmessage;
  const lateClose = socket.onclose;
  transport.unsubscribe();
  transport.unsubscribe();
  lateClose();
  lateMessage({ data: JSON.stringify({ type: 'status', state: 'ended', username: '' }) });

  assert.equal(socket.closed, true);
  assert.equal(socket.onmessage, null);
  assert.equal(transport.statuses.length, 1);
  assert.equal(transport.timers.size, 0);
});

test('La reconexión aumenta la espera, la limita y la reinicia al conectar', () => {
  const transport = createTransport();

  for (let attempt = 0; attempt < 6; attempt++) {
    transport.sockets.at(-1).onclose();
    transport.retry();
  }

  assert.deepEqual(transport.delays, [1000, 2000, 4000, 8000, 10000, 10000]);
  const socket = transport.sockets.at(-1);
  socket.onopen();
  socket.onclose();
  assert.equal(transport.delays.at(-1), 1000);

  transport.unsubscribe();
  assert.equal(transport.timers.size, 0);
  assert.equal(socket.closed, true);
});

test('Montar de nuevo después de limpiar no deja el socket anterior activo', () => {
  const first = createTransport();
  first.unsubscribe();
  const second = createTransport();

  assert.equal(first.sockets[0].closed, true);
  assert.equal(first.timers.size, 0);
  assert.equal(second.sockets.length, 1);
  assert.equal(second.sockets[0].closed, undefined);
  second.unsubscribe();
});

test('Los comandos conservan rutas, datos y cancelación HTTP', async () => {
  const requests = [];
  const { load } = createModuleLoader({
    window: { location: { hostname: 'localhost' } },
    async fetch(url, options) {
      requests.push({ url, ...options });
      return { ok: true, json: async () => ({}) };
    },
  });
  const { sendLiveCommand } = load(liveRoot + 'api.ts');
  const controller = new AbortController();

  await sendLiveCommand('connect', '@ari.23ff', controller.signal);
  await sendLiveCommand('disconnect', '', controller.signal);
  await sendLiveCommand('simulate', '', controller.signal);

  assert.deepEqual(
    requests.map((request) => request.url),
    [
      '/api/live/commands/connect',
      '/api/live/commands/disconnect',
      '/api/live/commands/simulate',
    ],
  );
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].headers.authorization, undefined);
  assert.equal(requests[0].headers['x-session-id'], undefined);
  assert.equal(requests[0].credentials, 'same-origin');
  assert.deepEqual(JSON.parse(requests[0].body), { username: '@ari.23ff' });
  assert.equal(requests[1].body, '{}');
  controller.abort();
  assert.ok(requests.every((request) => request.signal.aborted));
});

test('El panel conecta al dominio publico con WSS y mantiene el puerto local de desarrollo', () => {
  const { load } = createModuleLoader();
  const { getSessionEventsUrl } = load(liveRoot + 'api.ts');
  const session = { id: 'session-id', viewToken: 'read-only' };
  for (const [origin, target] of [
    ['https://live.example.test', 'wss://live.example.test'],
    ['https://live.example.test:8443', 'wss://live.example.test:8443'],
    ['http://localhost:3000', 'ws://localhost:4100'],
    ['http://127.0.0.1:3000', 'ws://127.0.0.1:4100'],
    ['http://[::1]:3000', 'ws://[::1]:4100'],
  ]) {
    const url = new URL(getSessionEventsUrl(origin, session));
    assert.equal(url.origin, target);
    assert.equal(url.pathname, '/events');
    assert.equal(url.searchParams.get('token'), session.viewToken);
    assert.equal(url.searchParams.get('replay'), '0');
  }
});

test('Los errores de la API se muestran sin confundirlos con fallos de red', async () => {
  const { load, context } = createModuleLoader({
    window: { location: { hostname: '127.0.0.1' } },
    async fetch() {
      return {
        ok: false,
        json: async () => ({ error: 'Ya hay una conexión en curso.' }),
      };
    },
  });
  const { sendLiveCommand, describeCommandError } = load(liveRoot + 'api.ts');
  const signal = new AbortController().signal;

  await assert.rejects(
    sendLiveCommand('connect', 'ari.23ff', signal),
    /conexión en curso/,
  );
  context.fetch = async () => {
    throw new TypeError('fetch failed');
  };
  await assert.rejects(sendLiveCommand('simulate', '', signal), TypeError);
  assert.match(describeCommandError(new TypeError('fetch failed')), /Inícialo/);
  assert.equal(describeCommandError(new Error('Mensaje API')), 'Mensaje API');
});

test('Las páginas se renderizan en servidor sin necesitar window ni abrir sockets', () => {
  const { load } = createModuleLoader(
    {},
    {
      // Fuera de Next se sustituye solo la frontera de la Server Action.
      '../settings-actions': { saveLiveSettings: async (state) => state },
    },
  );
  const { default: Home } = load('../src/app/(public)/page.tsx');
  const { LiveConnectionPanel } = load(liveRoot + 'components/live-connection-panel.tsx');
  const { StudioLiveSession } = load('../src/features/studio/live-session-provider.tsx');
  const catalog = renderToStaticMarkup(React.createElement(Home));
  const panel = renderToStaticMarkup(
    React.createElement(
      StudioLiveSession,
      {},
      React.createElement(LiveConnectionPanel, { initialUsername: '' }),
    ),
  );

  assert.match(catalog, /El árbol de los mods/);
  assert.match(catalog, /src="\/overlays\/arbol-navideno\/index\.html"/);
  assert.match(catalog, /src="\/overlays\/bombonera-navidad\/index\.html"/);
  assert.doesNotMatch(catalog, /(?:src|href)="[^"]*live=1/);
  assert.match(catalog, /La bombonera de Navidad/);
  assert.equal((catalog.match(/<article/g) || []).length, 3);
  assert.match(catalog, /href="\/panel\/overlays\/galleta"/);
  assert.match(catalog, /href="\/panel\/overlays\/jarra"/);
  assert.match(catalog, /href="\/panel\/audio\/stickers"/);
  assert.match(panel, /name="username"/);
  assert.doesNotMatch(panel, /Enviar regalo de prueba/);
  assert.doesNotMatch(panel, /href=.*live=1/);
});
