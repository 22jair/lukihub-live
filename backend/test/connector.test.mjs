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
