import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import {
  createAudioToken,
  createControlHeaders,
} from '../src/security/control-proof.mjs';
import { createApplication } from '../src/app.mjs';
import { loadConfig } from '../src/config.mjs';
import {
  FakeHttpServer,
  FakeSocketServer,
  FakeConnector,
  fakeTimers,
  request,
  gift,
} from './helpers.mjs';

function setup(
  createConnector = async () =>
    new FakeConnector({
      onConnect: (self) => self.emit('gift', gift),
    }),
) {
  const server = new FakeHttpServer();
  const sockets = new FakeSocketServer();
  const timers = fakeTimers();
  let handler;
  const app = createApplication({
    config: loadConfig({ LIVE_CONTROL_SECRET: 'a'.repeat(64) }),
    createConnector,
    createSocketServer: () => sockets,
    createHttpServer: (callback) => {
      handler = callback;
      return server;
    },
    timers,
  });

  async function createBrowser() {
    const account = { userId: randomUUID(), sessionId: randomUUID(), version: 1 };
    const body = { action: 'session', account };
    const response = await request(handler, {
      method: 'POST',
      url: '/control',
      headers: {
        'content-type': 'application/json',
        ...createControlHeaders('a'.repeat(64), body),
      },
      body: JSON.stringify(body),
    });
    assert.equal(response.code, 200);
    const credentials = response.data;
    const command = (path, args = {}) => {
      const payload = { action: path.slice(1), account, ...args };
      return request(handler, {
        method: 'POST',
        url: '/control',
        headers: {
          'content-type': 'application/json',
          ...createControlHeaders('a'.repeat(64), payload),
        },
        body: JSON.stringify(payload),
      });
    };

    const url = `/events?session=${credentials.id}&token=${credentials.viewToken}`;
    server.emit('upgrade', { url, headers: {} }, {}, Buffer.alloc(0));
    return { credentials, command, account, client: sockets.lastClient };
  }

  return {
    app,
    server,
    sockets,
    timers,
    createBrowser,
    get handler() {
      return handler;
    },
  };
}

test('Aplicación: crea una sesión bajo demanda y conecta HTTP con su WebSocket', async () => {
  const connector = new FakeConnector({ onConnect: (self) => self.emit('gift', gift) });
  const system = setup(async () => connector);
  assert.equal(system.server.listenCalls, 0);
  assert.equal(connector.connectCalls, 0);
  const browser = await system.createBrowser();
  assert.equal(browser.client.messages[0].state, 'disconnected');
  await system.app.start();
  assert.equal(system.server.host, '127.0.0.1');
  const result = await browser.command('/connect', { username: 'ari' });
  assert.equal(result.code, 200);
  assert.ok(browser.client.messages.some((message) => message.type === 'gift'));
  assert.equal(browser.client.messages.at(-1).state, 'connected');

  const first = system.app.close();
  assert.equal(first, system.app.close());
  await first;
  assert.equal(connector.disconnectCalls, 1);
  assert.equal(system.server.closeCalls, 1);
  assert.equal(system.timers.intervals.size, 0);
  assert.equal(browser.client.terminated, true);
  await assert.rejects(system.app.start(), /cerrando/);
});

test('Aplicación: simula un emote desde el panel sin conectar TikTok', async (t) => {
  const system = setup();
  t.after(() => system.app.close());
  const browser = await system.createBrowser();
  assert.equal((await browser.command('/emote-simulate')).code, 409);
  const sync = { payload: { syncId: randomUUID() } };
  const disconnected = await browser.command('/emote-sync-start', sync);
  assert.equal(disconnected.code, 409);
  assert.match(disconnected.data.error, /Conecta un LIVE/);

  const { id, controlToken } = browser.credentials;
  const token = createAudioToken('a'.repeat(64), id, controlToken);
  system.server.emit(
    'upgrade',
    { url: `/events?session=${id}&token=${token}&channel=audio`, headers: {} },
    {},
    Buffer.alloc(0),
  );
  const source = system.sockets.lastClient;
  const catalog = await browser.command('/emote-catalog');
  assert.equal(catalog.data.audioReady, true);
  assert.equal(catalog.data.status.state, 'disconnected');
  assert.equal(catalog.data.syncing, false);
  assert.deepEqual(catalog.data.observed, []);
  assert.equal((await browser.command('/emote-simulate')).code, 200);
  assert.deepEqual(source.messages.at(-1), {
    type: 'audio-emotes',
    creatorId: 'demo',
    ids: ['demo'],
  });
  assert.equal(
    browser.client.messages.some((event) => event.type === 'audio-emotes'),
    false,
  );
});

test('Aplicación: al sincronizar distingue un LIVE conectado sin ID de creador', async (t) => {
  const system = setup();
  t.after(() => system.app.close());
  const browser = await system.createBrowser();
  const connection = await browser.command('/connect', { username: 'ari' });
  assert.equal(connection.data.state, 'connected');

  const payload = { syncId: randomUUID() };
  const sync = await browser.command('/emote-sync-start', { payload });
  assert.equal(sync.code, 409);
  assert.match(sync.data.error, /TikTok no devolvió el ID del creador/);
  const catalog = await browser.command('/emote-catalog', { payload });
  assert.equal(catalog.data.syncing, false);
});

test('Chat por voz: solo un lector autenticado por cuenta recibe comentarios nuevos', async (t) => {
  const traces = [];
  t.mock.method(console, 'info', (line) => traces.push(JSON.parse(line)));
  const connector = new FakeConnector();
  const system = setup(async () => connector);
  t.after(() => system.app.close());
  const browser = await system.createBrowser();
  const other = await system.createBrowser();
  const chatSession = async (
    owner,
    payload = { audience: 'public', minimumFanLevel: null, revision: 0 },
  ) => {
    const result = await owner.command('/chat-session', { payload });
    assert.equal(result.code, 200);
    assert.deepEqual(Object.keys(result.data).sort(), ['chatToken', 'id']);
    return result.data;
  };
  const { id, chatToken } = await chatSession(browser);
  const { id: otherId, chatToken: otherToken } = await chatSession(other);
  const subscribe = (session, token, channel = 'chat') => {
    system.server.emit(
      'upgrade',
      {
        url: `/events?session=${session}&token=${token}&channel=${channel}`,
        headers: { origin: 'http://127.0.0.1:3000' },
      },
      {},
      Buffer.alloc(0),
    );
    return system.sockets.lastClient;
  };
  const invalid = subscribe(id, browser.credentials.viewToken);
  assert.equal(invalid.closeCode, 4401);
  assert.deepEqual(invalid.messages, []);
  assert.equal(subscribe(id, chatToken, 'audio').closeCode, 4401);
  assert.equal(subscribe(otherId, chatToken).closeCode, 4401);

  const first = subscribe(id, chatToken);
  const second = subscribe(id, chatToken);
  const anotherAccount = subscribe(otherId, otherToken);
  const audio = subscribe(
    id,
    createAudioToken('a'.repeat(64), id, browser.credentials.controlToken),
    'audio',
  );
  assert.deepEqual(first.messages.at(-1), { type: 'chat-source', active: true });
  assert.deepEqual(second.messages.at(-1), { type: 'chat-source', active: false });
  const comment = { type: 'chat-comment', username: 'fan', text: 'Hola' };
  const received = (client) =>
    client.messages.filter((event) => event.type === comment.type);
  connector.emit('chat', { roomId: '', event: comment });
  assert.equal(received(first).length, 0);
  assert.equal((await browser.command('/connect', { username: 'ari' })).code, 200);
  connector.emit('chat', { roomId: '', event: comment });
  assert.deepEqual(received(first), [comment]);
  for (const client of [second, anotherAccount, audio, browser.client]) {
    assert.deepEqual(received(client), []);
  }
  first.close();
  assert.deepEqual(second.messages.at(-1), { type: 'chat-source', active: true });
  assert.deepEqual(received(second), []);
  connector.emit('chat', { roomId: '', event: comment });
  assert.deepEqual(received(second), [comment]);

  const restricted = {
    audience: 'moderators_and_subscribers_and_fan_club',
    minimumFanLevel: 20,
    revision: 1,
  };
  assert.equal((await chatSession(browser, restricted)).chatToken, chatToken);
  assert.deepEqual(second.messages.at(-1), { type: 'chat-audience-changed' });
  assert.equal(
    anotherAccount.messages.some((event) => event.type === 'chat-audience-changed'),
    false,
  );
  await chatSession(browser); // An older response cannot restore Public.
  const emit = (username, audience) =>
    connector.emit('chat', { roomId: '', audience, event: { ...comment, username } });
  emit('public', {});
  emit('level19', { fanLevel: 19 });
  emit('wrong_club', { fanClubAnchorId: '700', scopedFanLevel: 99 });
  emit('mod', { moderator: true });
  emit('subscriber', { subscriber: true });
  emit('fan20', { fanLevel: 20 });
  assert.deepEqual(
    received(second).map(({ username }) => username),
    ['fan', 'mod', 'subscriber', 'fan20'],
  );

  await chatSession(browser, {
    audience: 'fan_club',
    minimumFanLevel: 1,
    voiceRules: { paisana_jacinta: { audience: 'moderators', minimumFanLevel: null } },
    revision: 2,
  });
  emit('mod', { moderator: true });
  emit('fan1', { fanLevel: 1 });
  assert.deepEqual(received(second).at(-1), { ...comment, username: 'fan1' });
  const voiceComment = { ...comment, text: '!vpj Hola Ari' };
  connector.emit('chat', { roomId: '', audience: { fanLevel: 2 }, event: voiceComment });
  assert.equal(received(second).length, 5);
  assert.equal(
    audio.messages.some((message) => message.type === 'audio-voice-live'),
    false,
  );
  second.close();
  connector.emit('chat', {
    roomId: '',
    audience: { moderator: true },
    event: voiceComment,
  });
  const delivery = audio.messages.at(-1);
  assert.equal(delivery.type, 'audio-voice-live');
  const [, traceId, text, attemptId] = JSON.parse(
    Buffer.from(delivery.ticket.split('.')[0], 'base64url'),
  );
  assert.equal(text, voiceComment.text);
  assert.match(attemptId, /^[a-f0-9-]{36}$/);
  assert.equal(delivery.traceId, traceId);
  assert.deepEqual(
    traces
      .filter((trace) => trace.traceId === traceId)
      .map(({ stage, outcome }) => [stage, outcome]),
    [
      ['comment', 'received'],
      ['audience', 'allowed'],
      ['ticket', 'issued'],
    ],
  );
  const denied = audio.messages.find(
    (message) => message.type === 'audio-voice-diagnostic',
  );
  assert.deepEqual(
    traces
      .filter((trace) => trace.traceId === denied.traceId)
      .map(({ stage, outcome }) => [stage, outcome]),
    [
      ['comment', 'received'],
      ['audience', 'denied'],
    ],
  );
  assert.equal(JSON.stringify(traces).includes(voiceComment.text), false);
  assert.equal(JSON.stringify(traces).includes(delivery.ticket), false);

  const preview = { clipId: randomUUID(), traceId: randomUUID() };
  const withoutTrace = await browser.command('/voice-preview', {
    payload: { clipId: preview.clipId },
  });
  assert.equal(withoutTrace.code, 400);
  assert.equal(audio.messages.at(-1), delivery);
  const manual = await browser.command('/voice-preview', { payload: preview });
  assert.equal(manual.code, 200);
  assert.deepEqual(audio.messages.at(-1), { type: 'audio-voice-preview', ...preview });

  await browser.command('/disconnect');
  emit('fan_late', { fanLevel: 20 });
  assert.equal(received(second).length, 5);
});

test('Aplicación: dos navegadores conectan cuentas distintas sin cruzar regalos ni controles', async () => {
  const connectors = new Map();
  const system = setup(async (username) => {
    const connector = new FakeConnector();
    connectors.set(username, connector);
    return connector;
  });
  const first = await system.createBrowser();
  const second = await system.createBrowser();
  assert.notEqual(first.credentials.id, second.credentials.id);
  assert.equal((await first.command('/connect', { username: 'ari' })).code, 200);
  assert.equal((await second.command('/connect', { username: 'otro' })).code, 200);
  connectors.get('ari').emit('gift', { ...gift, id: 'gift-ari' });
  connectors.get('otro').emit('gift', { ...gift, id: 'gift-otro' });

  const gifts = (browser) =>
    browser.client.messages.filter((message) => message.type === 'gift');
  assert.deepEqual(
    gifts(first).map((event) => event.id),
    ['gift-ari'],
  );
  assert.deepEqual(
    gifts(second).map((event) => event.id),
    ['gift-otro'],
  );
  await first.command('/simulate');
  assert.equal(gifts(first).length, 2);
  assert.equal(gifts(second).length, 1);

  const forgedControl = await request(system.handler, {
    method: 'POST',
    url: '/control',
    body: '{}',
    headers: {
      'content-type': 'application/json',
      'x-session-id': second.credentials.id,
      authorization: `Bearer ${first.credentials.controlToken}`,
    },
  });
  assert.equal(forgedControl.code, 401);
  assert.equal(connectors.get('otro').disconnectCalls, 0);

  const transport = {
    destroy() {
      this.destroyed = true;
    },
  };
  system.server.emit(
    'upgrade',
    {
      url: `/events?session=${second.credentials.id}&token=${first.credentials.viewToken}`,
      headers: {},
    },
    transport,
    Buffer.alloc(0),
  );
  assert.equal(system.sockets.lastClient.closeCode, 4401);
  assert.deepEqual(system.sockets.lastClient.messages, []);

  await first.command('/connect', { username: 'nuevo' });
  assert.equal(connectors.get('ari').disconnectCalls, 1);
  assert.equal(connectors.get('otro').disconnectCalls, 0);
  assert.equal(second.client.messages.at(-1).id, 'gift-otro');
  await first.command('/disconnect');
  connectors.get('otro').emit('gift', { ...gift, id: 'otro-sigue' });
  assert.equal(gifts(first).length, 2);
  assert.equal(gifts(second).at(-1).id, 'otro-sigue');

  // Una fuente que reconecta se reincorpora a su sesión, sin abrir otro LIVE.
  second.client.close();
  system.server.emit(
    'upgrade',
    {
      url: `/events?session=${second.credentials.id}&token=${second.credentials.viewToken}`,
      headers: {},
    },
    {},
    Buffer.alloc(0),
  );
  assert.equal(system.sockets.lastClient.messages[0].username, 'otro');
  assert.equal(connectors.get('otro').connectCalls, 1);
  await system.app.close();
  assert.equal(connectors.get('otro').disconnectCalls, 1);
});

test('Aplicación: un fallo del proveedor al cerrar no impide liberar HTTP y WebSocket', async () => {
  const connector = new FakeConnector({
    onDisconnect: () => {
      throw new Error('close failed');
    },
  });
  const system = setup(async () => connector);
  const browser = await system.createBrowser();
  await browser.command('/connect', { username: 'ari' });
  await assert.rejects(system.app.close(), AggregateError);
  assert.equal(system.server.closeCalls, 1);
  assert.equal(system.sockets.closeCalls, 1);
  assert.equal(system.timers.intervals.size, 0);
});

test('Aplicación: error de puerto se propaga y permite limpiar el servidor', async () => {
  const system = setup();
  system.server.failStart = true;
  await assert.rejects(system.app.start(), /port busy/);
  await system.app.close();
  assert.equal(system.timers.intervals.size, 0);
});

test('Aplicación: una fuente externa recupera regalos y comparte los nuevos sin cookies', async () => {
  const connector = new FakeConnector();
  const system = setup(async () => connector);
  const browser = await system.createBrowser();
  await browser.command('/connect', { username: 'streamer' });
  connector.emit('gift', {
    ...gift,
    id: 'old-1',
    count: 3,
    imageUrl: 'https://cdn.example.test/gift.png',
  });
  connector.emit('gift', {
    ...gift,
    id: 'old-2',
    count: 2,
    imageUrl: 'https://cdn.example.test/gift.png',
  });

  system.server.emit(
    'upgrade',
    {
      url: `/events?session=${browser.credentials.id}&token=${browser.credentials.viewToken}`,
      headers: { origin: 'null' },
    },
    {},
    Buffer.alloc(0),
  );
  const studio = system.sockets.lastClient;
  const state = studio.messages.find((event) => event.type === 'jar-state');
  assert.equal(state.gifts.length, 1);
  assert.equal(state.gifts[0].count, 5);
  assert.equal(state.gifts[0].imageUrl, 'https://cdn.example.test/gift.png');
  connector.emit('gift', { ...gift, id: 'new-gift' });
  assert.equal(browser.client.messages.at(-1).id, 'new-gift');
  assert.equal(studio.messages.at(-1).id, 'new-gift');

  const cleared = await browser.command('/clear');
  assert.equal(cleared.code, 200);
  assert.deepEqual(studio.messages.at(-1), { type: 'jar-state', gifts: [] });
  assert.deepEqual(browser.client.messages.at(-1), { type: 'jar-state', gifts: [] });
  await system.app.close();
});
