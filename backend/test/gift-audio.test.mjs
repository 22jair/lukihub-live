import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createTikTokConnectorFactory } from '../src/tiktok/connector.mjs';
import { createLiveSession } from '../src/live/session.mjs';
import { createAccountController } from '../src/live/account-controller.mjs';
import { createSessionRegistry } from '../src/live/session-registry.mjs';
import { deferred, FakeConnector } from './helpers.mjs';

async function connectingGiftSession(t) {
  const profile = deferred();
  const readingProfile = deferred();
  const provider = new EventEmitter();
  provider.connect = async () => ({ roomId: '42' });
  provider.disconnect = async () => {};
  provider.webClient = {
    getJsonObjectFromTikTokApi() {
      readingProfile.resolve();
      return profile.promise;
    },
  };
  let audioReady = true;
  const session = createLiveSession({
    hasAudioSource: () => audioReady,
    createConnector: createTikTokConnectorFactory({
      loadSdk: async () => ({
        TikTokLiveConnection: class {
          constructor() {
            return provider;
          }
        },
      }),
    }),
  });
  const events = [];
  session.subscribe((event) => events.push(event));
  t.after(() => session.disconnect());
  const connecting = session.connect('streamer');
  await readingProfile.promise;
  return {
    session,
    events,
    connecting,
    setAudioReady(value) {
      audioReady = value;
    },
    finish() {
      profile.resolve({ data: { user: { id: '10', roomId: '42' } } });
    },
    send(count, repeatEnd = 0) {
      provider.emit('gift', {
        giftId: '5655',
        giftType: 1,
        groupId: '100',
        repeatCount: count,
        repeatEnd,
        user: { id: '20', fansClub: { data: { anchorId: '10', level: 20 } } },
      });
    },
  };
}

test('Regalos: conserva 1 → 3 durante la consulta del creador y completa ocho al conectar', async (t) => {
  const fixture = await connectingGiftSession(t);
  fixture.send(1);
  fixture.send(3);
  assert.equal(fixture.session.status.state, 'connecting');
  assert.equal(
    fixture.events.filter((event) => event.type === 'audio-live-gift').length,
    0,
  );
  fixture.finish();
  await fixture.connecting;
  fixture.send(8, 1);
  fixture.send(8, 1);
  const audio = fixture.events.filter((event) => event.type === 'audio-live-gift');
  assert.deepEqual(
    audio.map((event) => event.count),
    [1, 2, 5],
  );
  assert.deepEqual(
    audio.map((event) => event.audience.fanLevel),
    [20, 20, 20],
  );
  assert.equal(fixture.session.jarState.gifts[0].count, 8);
  const connected = fixture.events.findIndex(
    (event) => event.type === 'status' && event.state === 'connected',
  );
  assert.ok(fixture.events.indexOf(audio[0]) > connected);
});

test('Regalos: cancelar la conexión descarta los incrementos pendientes del intento anterior', async (t) => {
  const fixture = await connectingGiftSession(t);
  fixture.send(1);
  fixture.send(3);
  await fixture.session.disconnect();
  const fresh = fixture.session.connect('nuevo');
  fixture.finish();
  await fresh;
  await fixture.connecting;
  assert.equal(fixture.session.status.username, 'nuevo');
  assert.equal(
    fixture.events.filter((event) => event.type === 'audio-live-gift').length,
    0,
  );
});

test('Regalos: un combo que termina durante la consulta se publica una sola vez al conectar', async (t) => {
  const fixture = await connectingGiftSession(t);
  fixture.send(1);
  fixture.send(3);
  fixture.send(8, 1);
  fixture.send(8, 1);
  fixture.finish();
  await fixture.connecting;
  assert.deepEqual(
    fixture.events
      .filter((event) => event.type === 'audio-live-gift')
      .map((event) => event.count),
    [1, 2, 5],
  );
  assert.equal(fixture.session.jarState.gifts[0].count, 8);
});

test('Regalos: la cola provisional limita memoria y avisa al saturarse', async (t) => {
  const warning = t.mock.method(console, 'warn', () => {});
  const fixture = await connectingGiftSession(t);
  for (let count = 1; count <= 51; count++) {
    fixture.send(count);
  }
  fixture.finish();
  await fixture.connecting;
  const audio = fixture.events.filter((event) => event.type === 'audio-live-gift');
  assert.equal(audio.length, 50);
  assert.equal(
    audio.reduce((total, event) => total + event.count, 0),
    50,
  );
  assert.equal(warning.mock.callCount(), 1);
});

test('Regalos: no recupera incrementos recibidos sin fuente durante la conexión', async (t) => {
  const fixture = await connectingGiftSession(t);
  fixture.setAudioReady(false);
  fixture.send(1);
  fixture.send(3);
  fixture.setAudioReady(true);
  fixture.finish();
  await fixture.connecting;
  fixture.send(8, 1);
  assert.deepEqual(
    fixture.events
      .filter((event) => event.type === 'audio-live-gift')
      .map((event) => event.count),
    [5],
  );
});

test('Regalos: si la fuente desaparece antes de conectar, descarta su cola provisional', async (t) => {
  const fixture = await connectingGiftSession(t);
  fixture.send(3);
  fixture.setAudioReady(false);
  fixture.finish();
  await fixture.connecting;
  fixture.setAudioReady(true);
  fixture.send(8, 1);
  assert.deepEqual(
    fixture.events
      .filter((event) => event.type === 'audio-live-gift')
      .map((event) => event.count),
    [5],
  );
});

test('Regalos: un intento fallido o terminado no conserva audio para el siguiente', async (t) => {
  for (const outcome of ['failure', 'ended', 'disconnected']) {
    await t.test(outcome, async () => {
      const handshake = deferred();
      const connector = new FakeConnector({ onConnect: () => handshake.promise });
      let first = true;
      const session = createLiveSession({
        hasAudioSource: () => true,
        createConnector: async () => {
          if (first) {
            first = false;
            return connector;
          }
          return new FakeConnector();
        },
      });
      const events = [];
      session.subscribe((event) => events.push(event));
      const connecting = session.connect('streamer');
      await new Promise(setImmediate);
      connector.emit('giftIncrement', { giftId: '5655', count: 3, id: 'one' });
      if (outcome === 'failure') {
        const rejection = assert.rejects(connecting, /handshake failed/);
        handshake.reject(new Error('handshake failed'));
        await rejection;
      } else {
        connector.emit(outcome);
        handshake.resolve();
        await connecting;
      }
      await session.connect('nuevo');
      assert.equal(events.filter((event) => event.type === 'audio-live-gift').length, 0);
      await session.disconnect();
    });
  }
});

test('Regalos: publica solo incrementos nuevos del combo y no conserva sonidos sin fuente', async () => {
  const provider = new EventEmitter();
  provider.connect = async () => ({ roomId: '42', roomInfo: { owner: { id: '10' } } });
  provider.disconnect = async () => {};
  const createConnector = createTikTokConnectorFactory({
    loadSdk: async () => ({
      TikTokLiveConnection: class {
        constructor() {
          return provider;
        }
      },
    }),
  });
  let audioReady = true;
  const session = createLiveSession({
    createConnector,
    hasAudioSource: () => audioReady,
  });
  const events = [];
  session.subscribe((event) => events.push(event));
  await session.connect('streamer');
  const gift = { giftId: '5655', giftType: 1, groupId: '100', user: { id: '20' } };
  provider.emit('gift', { ...gift, repeatCount: 1, repeatEnd: 0 });
  provider.emit('gift', { ...gift, repeatCount: 3, repeatEnd: 0 });
  provider.emit('gift', { ...gift, repeatCount: 3, repeatEnd: 0 });
  provider.emit('gift', { ...gift, repeatCount: 2, repeatEnd: 0 });
  provider.emit('gift', { ...gift, repeatCount: 8, repeatEnd: 0 });
  assert.equal(events.filter((event) => event.type === 'audio-live-gift').length, 3);
  assert.equal(events.filter((event) => event.type === 'gift').length, 0);
  provider.emit('gift', { ...gift, repeatCount: 8, repeatEnd: 1 });
  provider.emit('gift', { ...gift, repeatCount: 8, repeatEnd: 1 });
  const audios = events.filter((event) => event.type === 'audio-live-gift');
  assert.deepEqual(
    audios.map((event) => event.count),
    [1, 2, 5],
  );
  assert.equal(audios[0].giftId, '5655');
  assert.deepEqual(audios[0].audience, {
    moderator: false,
    subscriber: false,
    fanLevel: 0,
  });
  assert.match(audios[0].deliveryId, /streak:20:5655:100:1$/);
  assert.equal(new Set(audios.map((event) => event.streakId)).size, 1);
  assert.equal(new Set(audios.map((event) => event.deliveryId)).size, 3);
  assert.equal(events.find((event) => event.type === 'gift').count, 8);
  audioReady = false;
  provider.emit('gift', { ...gift, groupId: '101', repeatCount: 1, repeatEnd: 1 });
  audioReady = true;
  provider.emit('gift', { ...gift, groupId: '101', repeatCount: 1, repeatEnd: 1 });
  assert.equal(events.filter((event) => event.type === 'audio-live-gift').length, 3);
  await session.disconnect();
  provider.emit('gift', { ...gift, groupId: '102', repeatCount: 8, repeatEnd: 1 });
  assert.equal(events.filter((event) => event.type === 'audio-live-gift').length, 3);
  await session.connect('streamer');
  provider.emit('gift', { ...gift, repeatCount: 8, repeatEnd: 1 });
  const reconnected = events.filter((event) => event.type === 'audio-live-gift');
  assert.equal(reconnected.length, 4);
  assert.equal(reconnected.at(-1).count, 8);
  assert.notEqual(reconnected.at(-1).streakId, audios[0].streakId);
  await session.disconnect();
});

test('Regalos: la audiencia proviene de TikTok y Quiéreme se limita al creador del LIVE', async () => {
  const provider = new EventEmitter();
  provider.connect = async () => ({ roomId: '42', roomInfo: { owner: { id: '10' } } });
  provider.disconnect = async () => {};
  const createConnector = createTikTokConnectorFactory({
    loadSdk: async () => ({
      TikTokLiveConnection: class {
        constructor() {
          return provider;
        }
      },
    }),
  });
  const session = createLiveSession({ createConnector, hasAudioSource: () => true });
  const events = [];
  session.subscribe((event) => events.push(event));
  await session.connect('streamer');
  const viewers = [
    { userIdentity: { isModeratorOfAnchor: true } },
    { user: { subscribeInfo: { isSubscribedToAnchor: true } } },
    { user: { fansClub: { data: { anchorId: '10', level: 20 } } } },
    { user: { fansClub: { data: { anchorId: '99', level: 50 } } } },
    { userIdentity: { isModeratorOfAnchor: 'true', isSubscriberOfAnchor: 'true' } },
  ];
  viewers.forEach((viewer, index) =>
    provider.emit('gift', {
      giftId: '5655',
      giftType: 2,
      msgId: String(index + 1),
      ...viewer,
    }),
  );
  assert.deepEqual(
    events
      .filter((event) => event.type === 'audio-live-gift')
      .map((event) => event.audience),
    [
      { moderator: true, subscriber: false, fanLevel: 0 },
      { moderator: false, subscriber: true, fanLevel: 0 },
      { moderator: false, subscriber: false, fanLevel: 20 },
      { moderator: false, subscriber: false, fanLevel: 0 },
      { moderator: false, subscriber: false, fanLevel: 0 },
    ],
  );
  assert.ok(
    events
      .filter((event) => event.type === 'gift')
      .every((event) => !('audience' in event)),
  );
  await session.disconnect();
});

test('Regalos: la prueba exige fuente, valida el ID y no activa jarra ni galleta', async () => {
  let audioReady = false;
  const sessions = createSessionRegistry({
    createSession: () =>
      createLiveSession({
        createConnector: async () => new FakeConnector(),
      }),
  });
  const controller = createAccountController({
    sessions,
    revokeSources() {},
    hasAudioSource: () => audioReady,
  });
  const account = { userId: randomUUID(), sessionId: randomUUID(), version: 1 };
  const credentials = await controller.execute({ action: 'session', account });
  const { session } = sessions.authorizeControl(credentials.id, credentials.controlToken);
  const events = [];
  session.subscribe((event) => events.push(event));
  await assert.rejects(
    controller.execute({ action: 'gift-test', account, payload: { giftId: '5655' } }),
    /fuente de audio/,
  );
  audioReady = true;
  await assert.rejects(
    controller.execute({ action: 'gift-test', account, payload: { giftId: 'demo' } }),
    /Regalo no valido/,
  );
  await controller.execute({ action: 'gift-test', account, payload: { giftId: '5655' } });
  assert.deepEqual(events, [{ type: 'audio-gift', giftId: '5655', test: true }]);
  assert.deepEqual(session.jarState.gifts, []);
  await controller.execute({ action: 'gift-rules-changed', account });
  assert.equal(events.at(-1).type, 'audio-rules-changed');
  await sessions.close();
});
