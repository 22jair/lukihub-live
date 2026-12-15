import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createTikTokConnectorFactory } from '../src/tiktok/connector.mjs';
import { createLiveSession } from '../src/live/session.mjs';
import { createAccountController } from '../src/live/account-controller.mjs';
import { createSessionRegistry } from '../src/live/session-registry.mjs';
import { FakeConnector } from './helpers.mjs';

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
