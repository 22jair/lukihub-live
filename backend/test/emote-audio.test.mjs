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

test('Detecta los emotes estructurados en ambos formatos y deduplica la entrega', async () => {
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

  const standalone = normalizeEmoteMessage({ common, emoteList: [item, item] }, 'emote');
  const mixed = normalizeEmoteMessage({ common, emotes: [{ emote: item }] }, 'chat');
  assert.deepEqual(standalone, mixed);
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
  assert.equal(received.filter((event) => event.type === 'audio-emotes').length, 0);
  assert.deepEqual(session.readEmoteCatalog().observed, []);

  // An audio source works independently of catalog discovery.
  audioReady = true;
  connector.emit('emotes', { ...standalone, messageId: '149' });
  assert.equal(received.filter((event) => event.type === 'audio-emotes').length, 1);

  session.startEmoteSync('panel-a');
  received.length = 0;
  connector.emit('emotes', standalone);
  connector.emit('emotes', mixed);
  assert.deepEqual(
    received.filter((event) => event.type === 'audio-emotes'),
    [{ type: 'audio-emotes', creatorId, ids: [emoteId] }],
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
  assert.equal(received.filter((event) => event.type === 'audio-emotes').length, 2);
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
