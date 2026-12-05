import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiveSession } from '../src/live/session.mjs';
import { createEventsGateway } from '../src/realtime/events-gateway.mjs';
import { createSessionRegistry } from '../src/live/session-registry.mjs';
import { createAudioToken } from '../src/security/control-proof.mjs';
import {
  normalizeEmoteMessage,
  readRoomCreator,
} from '../src/emotes/normalize-emote.mjs';
import {
  FakeSocketServer,
  FakeHttpServer,
  FakeConnector,
  fakeTimers,
  gift,
} from './helpers.mjs';

const creatorId = '7000000000000000001';
const emoteId = '7000000000000000002';
const common = { msgId: '150', roomId: '42' };
const item = { emoteId, image: { urlList: ['https://example.test/emote.png'] } };

test('Lee la audiencia de las insignias de TikTok sin confundir Quiéreme con regalos', () => {
  const read = (sender) =>
    normalizeEmoteMessage({ ...sender, emoteList: [item] }, 'emote').audience;
  assert.equal(read({ userIdentity: { isModeratorOfAnchor: true } }).moderator, true);
  assert.equal(read({ userIdentity: { isSubscriberOfAnchor: true } }).subscriber, true);
  assert.equal(read({ userIdentity: { isModeratorOfAnchor: 'true' } }).moderator, false);
  assert.equal(read({ userSceneTypes: [1] }).moderator, true);
  assert.equal(read({ userSceneTypes: [7] }).subscriber, true);
  assert.equal(
    read({ userSceneTypes: [], user: { badgeList: [{ sceneType: 1 }] } }).moderator,
    true,
  );
  const gift = { sceneType: 8, privilegeLogExtra: { level: '50' } };
  const fan = { sceneType: 10, privilegeLogExtra: { level: '21' } };
  assert.equal(read({ user: { badgeList: [gift] } }).fanLevel, 0);
  const audience = read({ user: { badgeList: [gift, fan] } });
  assert.equal(audience.fanLevel, 21);
  assert.equal(audience.subscriber, false);
  assert.equal(
    read({ user: { badgeList: [fan], fansClubInfo: { isSleeping: true } } }).fanLevel,
    0,
  );
});

test('Detecta ambos formatos de emote y publica la audiencia de la sala activa', async () => {
  assert.equal(
    readRoomCreator({ roomInfo: { data: { owner: { id_str: creatorId } } } }),
    creatorId,
  );
  assert.equal(readRoomCreator({ roomInfo: { owner: { id: Number(creatorId) } } }), '');
  assert.equal(normalizeEmoteMessage({ common, content: '😸' }, 'chat'), null);
  assert.equal(
    normalizeEmoteMessage({ common, emoteList: [{ emoteId: '0' }] }, 'emote'),
    null,
  );

  const standalone = normalizeEmoteMessage(
    { common, emoteList: [item, item], userIdentity: { isModeratorOfAnchor: true } },
    'emote',
  );
  const mixed = normalizeEmoteMessage(
    { common, emotes: [{ emote: item }], user: { badgeList: [{ sceneType: 4 }] } },
    'chat',
  );
  assert.deepEqual(standalone.emotes, mixed.emotes);
  const connector = new FakeConnector();
  connector.connect = async () => ({ creatorId, roomId: common.roomId });
  let audioReady = false;
  let now = 1000;
  const session = createLiveSession({
    createConnector: async () => connector,
    hasAudioSource: () => audioReady,
    now: () => now,
  });
  const received = [];
  session.subscribe((event) => received.push(event));
  await session.connect('ari');
  connector.emit('emotes', standalone);
  assert.equal(received.filter((event) => event.type === 'audio-live-emotes').length, 0);
  assert.deepEqual(session.readEmoteCatalog().observed, []);

  // An audio source works independently of catalog discovery.
  audioReady = true;
  const viewer = normalizeEmoteMessage({ common, emoteList: [item] }, 'emote');
  const scoped = (anchorId) =>
    normalizeEmoteMessage(
      {
        common,
        emoteList: [item],
        user: { fansClub: { data: { anchorId, level: 20 } } },
      },
      'emote',
    );
  connector.emit('emotes', scoped('99'));
  assert.equal(received.at(-1).audience.fanLevel, 0);
  connector.emit('emotes', scoped(creatorId));
  assert.equal(received.at(-1).audience.fanLevel, 20);

  session.startEmoteSync('panel-a');
  received.length = 0;
  connector.emit('emotes', { ...standalone, roomId: '43' });
  assert.deepEqual(session.readEmoteCatalog('panel-a').observed, []);
  assert.deepEqual(received, []);
  connector.emit('emotes', viewer);
  assert.equal(session.readEmoteCatalog('panel-a').observed[0].id, emoteId);
  connector.emit('emotes', standalone);
  connector.emit('emotes', mixed);
  assert.equal(received.length, 3);
  for (const event of received) {
    assert.equal(event.type, 'audio-live-emotes');
    assert.equal(event.creatorId, creatorId);
    assert.deepEqual(event.ids, [emoteId]);
    assert.equal(event.deliveryId, '42:150');
  }
  assert.deepEqual(
    received.map((event) => event.audience),
    [
      { moderator: false, subscriber: false, fanLevel: 0 },
      { moderator: true, subscriber: false, fanLevel: 0 },
      { moderator: false, subscriber: true, fanLevel: 0 },
    ],
  );
  assert.deepEqual(session.readEmoteCatalog('panel-b', true).observed, []);
  const active = session.readEmoteCatalog('panel-a');
  assert.equal(active.syncing, true);
  assert.equal(active.observed[0].image, item.image.urlList[0]);
  assert.equal(session.readEmoteCatalog('panel-a', true).syncing, false);
  const different = { id: '3', image: '' };
  connector.emit('emotes', { ...mixed, messageId: '151', emotes: [different] });
  assert.equal(received.at(-1).ids[0], different.id);
  assert.deepEqual(
    session.readEmoteCatalog('panel-a').observed.map((emote) => emote.id),
    [emoteId],
  );

  session.startEmoteSync('panel-b');
  now += 25_001;
  assert.equal(session.readEmoteCatalog('panel-b').syncing, false);
  await session.disconnect();
  connector.emit('emotes', { ...mixed, messageId: '152' });
  assert.equal(received.filter((event) => event.type === 'audio-live-emotes').length, 4);
});

test('Una sola fuente de audio por sesión, traspaso sin historial y aislamiento de la jarra', async () => {
  const httpServer = new FakeHttpServer();
  const socketServer = new FakeSocketServer();
  const sessions = createSessionRegistry({
    createSession: () =>
      createLiveSession({ createConnector: async () => new FakeConnector() }),
  });
  const controlSecret = 'a'.repeat(64);
  const gateway = createEventsGateway({
    httpServer,
    socketServer,
    sessions,
    controlSecret,
    timers: fakeTimers(),
    heartbeatMs: 30000,
    maxBufferedBytes: 1024,
  });
  const main = sessions.create();
  const second = sessions.create();
  function open(session, token, channel) {
    const search = new URLSearchParams({
      session: session.id,
      token,
      channel,
      replay: '0',
    });
    httpServer.emit(
      'upgrade',
      { url: `/events?${search}`, headers: {} },
      {},
      Buffer.alloc(0),
    );
    return socketServer.lastClient;
  }
  assert.equal(open(main, main.viewToken, 'audio').closeCode, 4401);
  const jar = open(main, main.viewToken, 'jar');
  const token = createAudioToken(controlSecret, main.id, main.controlToken);
  const wrongBinding = createAudioToken(controlSecret, main.id, second.controlToken);
  assert.equal(open(main, wrongBinding, 'audio').closeCode, 4401);
  const first = open(main, token, 'audio');
  const standby = open(main, token, 'audio');
  const other = open(
    second,
    createAudioToken(controlSecret, second.id, second.controlToken),
    'audio',
  );
  assert.equal(gateway.hasAudioSource(main.id), true);
  assert.deepEqual(first.messages.at(-1), { type: 'audio-source', active: true });
  assert.deepEqual(standby.messages.at(-1), { type: 'audio-source', active: false });

  const message = { type: 'audio-emotes', creatorId, ids: [emoteId] };
  const heard = (client) =>
    client.messages.filter((event) => event.type === message.type);
  gateway.publish(main.id, gift);
  gateway.publish(main.id, message);
  assert.deepEqual(heard(first), [message]);
  assert.deepEqual(heard(standby), []);
  assert.deepEqual(heard(other), []);
  assert.deepEqual(heard(jar), []);
  assert.equal(jar.messages.at(-1).type, 'gift');
  assert.equal(
    first.messages.some((event) => event.type === 'gift'),
    false,
  );

  first.close();
  assert.deepEqual(standby.messages.at(-1), { type: 'audio-source', active: true });
  assert.deepEqual(heard(standby), []);
  gateway.publish(main.id, message);
  assert.deepEqual(heard(standby), [message]);
  gateway.revoke(main.id);
  assert.equal(gateway.hasAudioSource(main.id), false);
  assert.equal(standby.closeCode, 4401);
  assert.equal(gateway.hasAudioSource(second.id), true);
  await gateway.close();
  await sessions.close();
});
