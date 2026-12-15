import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createTikTokConnectorFactory } from '../src/tiktok/connector.mjs';

function sdkFixture(modern, { state, webClient } = {}) {
  let provider;
  class Provider extends EventEmitter {
    constructor(username, options) {
      super();
      this.username = username;
      this.options = options;
      this.webClient = webClient;
      provider = this;
    }
    async connect() {
      this.emit(modern ? 'rawGift' : 'gift', {
        giftId: '5',
        giftType: 2,
        msgId: '1',
        giftPictureUrl: 'https://p19-webcast.tiktokcdn.com/gift/test.png',
      });
      return state;
    }
    async disconnect() {
      this.stopped = true;
      this.emit('error', new Error('closing'));
    }
  }
  const sdk = modern
    ? {
        TikTokLiveConnection: Provider,
        WebcastEvent: {
          GIFT: 'rawGift',
          STREAM_END: 'rawEnd',
        },
        ControlEvent: {
          ERROR: 'rawError',
          DISCONNECTED: 'rawClose',
        },
      }
    : { WebcastPushConnection: Provider };
  return {
    sdk,
    get provider() {
      return provider;
    },
  };
}

for (const modern of [true, false]) {
  test(`Conector: adapta SDK ${modern ? 'moderno' : 'anterior'} y normaliza antes de emitir`, async () => {
    const fixture = sdkFixture(modern);
    const factory = createTikTokConnectorFactory({
      signApiKey: 'private',
      loadSdk: async () => fixture.sdk,
    });
    const connector = await factory('ari');
    const gifts = [],
      states = [];
    const unsubscribe = connector.subscribe({
      gift: (gift) => gifts.push(gift),
      disconnected: () => states.push('disconnected'),
      ended: () => states.push('ended'),
    });
    await connector.connect();
    assert.equal(fixture.provider.username, 'ari');
    assert.equal(fixture.provider.options.processInitialData, false);
    assert.equal(fixture.provider.options.enableExtendedGiftInfo, true);
    assert.equal(fixture.provider.options.signApiKey, 'private');
    assert.equal(gifts[0].type, 'gift');
    assert.equal(gifts[0].count, 1);
    assert.equal(gifts[0].imageUrl, 'https://p19-webcast.tiktokcdn.com/gift/test.png');
    fixture.provider.emit(modern ? 'rawClose' : 'disconnected');
    fixture.provider.emit(modern ? 'rawEnd' : 'streamEnd');
    assert.deepEqual(states, ['disconnected', 'ended']);
    unsubscribe();
    await connector.disconnect();
    assert.equal(fixture.provider.stopped, true);
    assert.equal(fixture.provider.listenerCount(modern ? 'rawGift' : 'gift'), 0);
    fixture.provider.emit('error', new Error('late'));
  });
}

test('Conector: error claro si el paquete no ofrece una clase compatible', async () => {
  const factory = createTikTokConnectorFactory({ loadSdk: async () => ({}) });
  await assert.rejects(factory('ari'), /incompatible/);
});

test('Conector: entrega el texto solo al lector de chat y conserva los emotes del mensaje', async () => {
  const fixture = sdkFixture(true);
  const factory = createTikTokConnectorFactory({ loadSdk: async () => fixture.sdk });
  const connector = await factory('ari');
  let wantsChat = false;
  const comments = [];
  const emotes = [];
  connector.subscribe({
    wantsChat: () => wantsChat,
    chat: (comment) => comments.push(comment),
    emotes: (message) => emotes.push(message),
  });
  await connector.connect();
  const message = {
    user: { displayId: 'Viewer.1', fansClubInfo: { fansLevel: 20 } },
    userIdentity: { isModeratorOfAnchor: true },
    userSceneTypes: [4],
    content: ' !voz Hola Ari ',
    common: { roomId: '52' },
    emotes: [{ emote: { emoteId: '42' } }],
  };
  fixture.provider.emit('chat', message);
  assert.equal(comments.length, 0);
  wantsChat = true;
  fixture.provider.emit('chat', message);
  fixture.provider.emit('chat', { ...message, content: '' });
  fixture.provider.emit('chat', {
    ...message,
    user: { ...message.user, displayId: undefined, uniqueId: 'Viewer.1' },
    content: undefined,
    comment: 'Texto anterior',
  });
  assert.deepEqual(comments, [
    {
      roomId: '52',
      audience: {
        moderator: true,
        subscriber: true,
        fanLevel: 20,
        fanClubAnchorId: '',
        scopedFanLevel: 0,
      },
      event: { type: 'chat-comment', username: 'viewer.1', text: '!voz Hola Ari' },
    },
    {
      ...comments[0],
      event: { type: 'chat-comment', username: 'viewer.1', text: 'Texto anterior' },
    },
  ]);
  assert.deepEqual(
    emotes.map(({ emotes }) => emotes[0].id),
    ['42', '42', '42', '42'],
  );
  await connector.disconnect();
});

test('Conector: prefiere el ID exacto del anfitrión y consulta el perfil solo si falta', async () => {
  const creatorId = '7000000000000000001';
  const roomId = '52';
  const state = { roomId, roomInfo: { data: { owner_user_id: creatorId } } };
  const profileUser = { id: creatorId, roomId, uniqueId: 'ari' };
  let requests = 0;
  const webClient = {
    async getJsonObjectFromTikTokApi(path, { uniqueId }) {
      assert.equal(path, 'api-live/user/room/');
      assert.equal(uniqueId, 'ari');
      requests++;
      return { statusCode: 0, data: { user: profileUser } };
    },
  };
  const fixture = sdkFixture(true, { state, webClient });
  const factory = createTikTokConnectorFactory({ loadSdk: async () => fixture.sdk });
  const fromRoom = await factory('ari');
  assert.deepEqual(await fromRoom.connect(), { creatorId, roomId });
  assert.equal(requests, 0);

  state.roomInfo.data.owner_user_id = Number(creatorId);
  const fromProfile = await factory('ari');
  assert.deepEqual(await fromProfile.connect(), { creatorId, roomId });
  assert.equal(requests, 1);

  profileUser.roomId = '53';
  const fromDifferentRoom = await factory('ari');
  assert.deepEqual(await fromDifferentRoom.connect(), { creatorId: '', roomId });
  assert.equal(requests, 2);
});

test('Conector: omite la lectura de emotes mientras nadie los necesita', async () => {
  const fixture = sdkFixture(false);
  const factory = createTikTokConnectorFactory({ loadSdk: async () => fixture.sdk });
  const connector = await factory('ari');
  const received = [];
  let watching = false;
  let reads = 0;
  connector.subscribe({
    wantsEmotes: () => watching,
    emotes: (message) => received.push(message),
  });
  const chat = {
    get emotes() {
      reads++;
      return [{ emote: { emoteId: '12' } }];
    },
  };
  fixture.provider.emit('chat', chat);
  assert.equal(reads, 0);
  watching = true;
  fixture.provider.emit('chat', chat);
  assert.equal(reads, 1);
  assert.deepEqual(received[0].emotes, [{ id: '12', image: '' }]);
  await connector.disconnect();
});

test('Conector: catálogo del LIVE y combo incremental de galleta comparten proveedor', async () => {
  const fixture = sdkFixture(true);
  const connector = await createTikTokConnectorFactory({
    loadSdk: async () => fixture.sdk,
  })('ari');
  let requests = 0;
  fixture.provider.fetchAvailableGifts = async () => {
    requests++;
    return { gifts: [{ id: 5879, name: 'Doughnut', diamond_count: 30 }] };
  };
  assert.deepEqual(await connector.getGiftCatalog(), [
    { id: '5879', name: 'Doughnut', coins: 30 },
  ]);
  assert.equal(requests, 1);
  fixture.provider.availableGifts = [{ id: 9999, name: 'Doughnut', diamond_count: 30 }];
  assert.deepEqual(await connector.getGiftCatalog(), [
    { id: '9999', name: 'Doughnut', coins: 30 },
  ]);
  assert.equal(requests, 1, 'Reutiliza el catálogo que ya cargó el SDK');
  const counts = [],
    completed = [],
    names = [],
    completedNames = [];
  connector.subscribe({
    fortuneGift: (gift) => {
      counts.push(gift.count);
      names.push(gift.name);
    },
    gift: (gift) => {
      completed.push(gift.count);
      completedNames.push(gift.name);
    },
  });
  const gift = {
    giftId: 5879,
    giftType: 1,
    groupId: 'g',
    user: { uniqueId: 'Pepito' },
    gift: { name: 'Donita' },
    extendedGiftInfo: { name: 'Doughnut' },
  };
  for (const count of [1, 2, 5]) {
    fixture.provider.emit('rawGift', { ...gift, repeatCount: count, repeatEnd: false });
  }
  fixture.provider.emit('rawGift', { ...gift, repeatCount: 5, repeatEnd: true });
  assert.deepEqual(counts, [1, 1, 3]);
  assert.deepEqual(completed, [5]);
  assert.deepEqual(names, ['Doughnut', 'Doughnut', 'Doughnut']);
  assert.deepEqual(completedNames, ['Donita'], 'Conserva los nombres del flujo de jarra');
  assert.equal(fixture.provider.listenerCount('rawGift'), 1);
  await connector.disconnect();
});
