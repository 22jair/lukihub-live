const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const { randomUUID } = require('node:crypto');
const {
  liveVoiceClipPrefix,
  previewVoiceClipPrefix,
  isVoiceTraceId,
  voiceClipHeader,
  traceVoice,
} = require('../public/shared/chat-voices.mjs');

const sourceScript = readFileSync(
  join(__dirname, '../public/overlays/emote-sounds/source.js'),
  'utf8',
).replace(/^import[\s\S]*?;\r?\n/gm, '');
const settle = () => new Promise(setImmediate);

test('El motor aplica volumen, espera y deduplicación a las reglas de regalos', async () => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  const played = [];
  audio.play = async () => played.push([audio.src, audio.volume]);
  const playback = createPlayback({
    audio,
    resolveClip: async (path) => path,
    onState() {},
  });
  const gift = {
    giftId: '2',
    path: 'gift.mp3',
    enabled: true,
    volume: 45,
    cooldown: 3,
    audience: 'public',
  };
  playback.setRules(
    [
      {
        creatorId: '1',
        emoteId: '2',
        path: 'sticker.mp3',
        audience: 'public',
        enabled: true,
        volume: 65,
        cooldown: 3,
      },
    ],
    [gift],
  );
  assert.equal(playback.enqueue({ giftId: '2', deliveryId: 'one' }), 'queued');
  assert.equal(playback.enqueue({ giftId: '2', deliveryId: 'one' }), 'duplicate');
  assert.equal(playback.enqueue({ giftId: '2', deliveryId: 'two' }), 'cooldown');
  assert.equal(playback.enqueue({ creatorId: '1', ids: ['2'] }), 'queued');
  playback.enqueuePreview('voice.mp3');
  await settle();
  assert.deepEqual(played, [['gift.mp3', 0.45]]);
  audio.dispatchEvent(new Event('ended'));
  await settle();
  audio.dispatchEvent(new Event('ended'));
  await settle();
  assert.deepEqual(played, [
    ['gift.mp3', 0.45],
    ['sticker.mp3', 0.65],
    ['voice.mp3', 1],
  ]);
  playback.setRules([], [{ ...gift, enabled: false }]);
  assert.equal(playback.enqueue({ giftId: '2' }), 'paused');
  assert.equal(playback.enqueue({ giftId: '2', test: true }), 'queued');
  playback.stop();
  playback.setRules([], [{ ...gift, volume: 0 }]);
  assert.equal(playback.enqueue({ giftId: '2' }), 'muted');
  assert.equal(playback.enqueue({ giftId: '99' }), 'unassigned');
  playback.stop();
});

test('Regalos: usa las mismas reglas de audiencia que stickers antes de deduplicar o aplicar espera', async () => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const cases = [
    ['public', undefined, null, 'queued'],
    ['moderators', undefined, null, 'restricted'],
    ['moderators', { moderator: true }, null, 'queued'],
    ['moderators', { subscriber: true }, null, 'restricted'],
    ['subscribers', { moderator: true }, null, 'restricted'],
    ['subscribers', { subscriber: true }, null, 'queued'],
    ['moderators_and_subscribers', { moderator: true }, null, 'queued'],
    ['moderators_and_subscribers', { subscriber: true }, null, 'queued'],
    ['fan_club', { fanLevel: 19 }, 20, 'restricted'],
    ['fan_club', { fanLevel: 20 }, 20, 'queued'],
    ['moderators_and_fan_club', { moderator: true }, 20, 'queued'],
  ];
  for (const [audience, viewer, minimumFanLevel, expected] of cases) {
    const audio = new EventTarget();
    audio.pause = audio.load = audio.removeAttribute = () => {};
    audio.play = async () => {};
    const playback = createPlayback({
      audio,
      resolveClip: async (path) => path,
      onState() {},
    });
    playback.setRules(
      [],
      [
        {
          giftId: '2',
          path: 'gift.mp3',
          volume: 65,
          cooldown: 3,
          enabled: true,
          audience,
          minimumFanLevel,
        },
      ],
    );
    assert.equal(
      playback.enqueue({ giftId: '2', audience: viewer, deliveryId: 'same' }),
      expected,
      audience,
    );
    if (expected === 'restricted') {
      assert.equal(
        playback.enqueue({
          giftId: '2',
          audience: { moderator: true, subscriber: true, fanLevel: 20 },
          deliveryId: 'same',
        }),
        'queued',
      );
    }
    playback.stop();
  }
});

test('La fuente carga y reproduce reglas de regalos sin exigir reglas de stickers', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  const played = [];
  audio.play = async () => played.push(audio.src);
  const source = mountSoundSource(t, {
    createPlayback,
    giftAudio: audio,
    fetch: async () => ({
      ok: true,
      json: async () => ({
        session: 'runtime',
        token: 'token',
        rules: [],
        giftRules: [
          {
            giftId: '5655',
            path: 'rose.mp3',
            enabled: true,
            volume: 65,
            cooldown: 0,
            audience: 'moderators',
          },
        ],
      }),
    }),
  });
  await settle();
  source.emit({ type: 'audio-source', active: true });
  await settle();
  source.emit({ type: 'audio-live-gift', giftId: '5655', deliveryId: 'one' });
  await settle();
  assert.deepEqual(played, []);
  source.emit({
    type: 'audio-live-gift',
    giftId: '5655',
    deliveryId: 'one',
    audience: { moderator: true },
  });
  await settle();
  assert.deepEqual(played, ['blob:rose.mp3']);
  audio.dispatchEvent(new Event('ended'));
  await settle();
  source.emit({ type: 'audio-gift', giftId: '5655', test: true });
  await settle();
  assert.deepEqual(played, ['blob:rose.mp3', 'blob:rose.mp3']);
});

test('Un combo de ocho rosas reproduce ocho sonidos desde el conector hasta la fuente', async (t) => {
  const { EventEmitter } = require('node:events');
  const { createTikTokConnectorFactory } =
    await import('../../backend/src/tiktok/connector.mjs');
  const { createLiveSession } = await import('../../backend/src/live/session.mjs');
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const cases = [
    { name: 'cada incremento', counts: [1, 2, 3, 4, 5, 6, 7, 8] },
    { name: 'saltos en el acumulado', counts: [1, 3, 8] },
    { name: 'solo el cierre', counts: [] },
    { name: 'sin identificador de combo', counts: [1, 3, 8], groupId: '0' },
    { name: 'regalo no acumulativo con cantidad', counts: [], giftType: 2 },
  ];
  for (const scenario of cases) {
    await t.test(scenario.name, async (t) => {
      const audio = new EventTarget();
      audio.pause = audio.load = audio.removeAttribute = () => {};
      const played = [];
      audio.play = async () => played.push(audio.src);
      let settingsReads = 0;
      const source = mountSoundSource(t, {
        createPlayback,
        giftAudio: audio,
        fetch: async () => {
          settingsReads++;
          return {
            ok: true,
            json: async () => ({
              session: 'runtime',
              token: 'token',
              rules: [],
              giftRules: [
                {
                  giftId: '5655',
                  path: 'rose.mp3',
                  enabled: true,
                  volume: 65,
                  cooldown: 3,
                  audience: 'moderators',
                },
              ],
            }),
          };
        },
      });
      await settle();
      source.emit({ type: 'audio-source', active: true });
      await settle();
      const provider = new EventEmitter();
      provider.connect = async () => ({
        roomId: '42',
        roomInfo: { owner: { id: '10' } },
      });
      provider.disconnect = async () => {};
      const session = createLiveSession({
        hasAudioSource: () => true,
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
      t.after(() => session.disconnect());
      const jar = [];
      session.subscribe((event) => {
        source.emit(event);
        if (event.type === 'gift') jar.push(event);
      });
      await session.connect('streamer');
      const gift = {
        giftId: '5655',
        giftType: scenario.giftType ?? 1,
        groupId: scenario.groupId ?? 'combo',
        msgId: 'final',
        user: { id: '20' },
        userIdentity: { isModeratorOfAnchor: true },
      };
      for (const count of scenario.counts) {
        provider.emit('gift', { ...gift, repeatCount: count, repeatEnd: 0 });
        provider.emit('gift', { ...gift, repeatCount: count, repeatEnd: 0 });
      }
      provider.emit('gift', { ...gift, repeatCount: 8, repeatEnd: 1 });
      provider.emit('gift', { ...gift, repeatCount: 8, repeatEnd: 1 });
      provider.emit('gift', { ...gift, repeatCount: 4, repeatEnd: 0 });
      await settle();
      for (let index = 0; index < 8; index++) {
        assert.equal(played.length, index + 1);
        audio.dispatchEvent(new Event('ended'));
        await settle();
      }
      assert.deepEqual(played, Array(8).fill('blob:rose.mp3'));
      assert.equal(jar.length, 1);
      assert.equal(jar[0].count, 8);
      assert.equal(settingsReads, 2, 'No se consulta configuración por cada rosa');
      assert.equal(source.sockets.length, 1, 'El combo utiliza un solo WebSocket');
    });
  }
});

test('Regalos: el combo aceptado continúa durante la espera y los combos nuevos la respetan', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  const played = [];
  audio.play = async () => played.push(audio.src);
  let time = 0;
  const playback = createPlayback({
    audio,
    resolveClip: async (path) => path,
    onState() {},
    now: () => time,
  });
  t.after(() => playback.stop());
  playback.setRules(
    [],
    [
      {
        giftId: '5655',
        path: 'rose.mp3',
        enabled: true,
        volume: 65,
        cooldown: 3,
        audience: 'moderators',
      },
    ],
  );
  const gift = { giftId: '5655', audience: { moderator: true } };
  assert.equal(playback.enqueue({ ...gift, streakId: 'a', deliveryId: 'a:1' }), 'queued');
  time = 100;
  assert.equal(
    playback.enqueue({ ...gift, streakId: 'a', deliveryId: 'a:3', count: 2 }),
    'queued',
  );
  assert.equal(
    playback.enqueue({ ...gift, streakId: 'a', deliveryId: 'a:3', count: 2 }),
    'duplicate',
  );
  assert.equal(
    playback.enqueue({ ...gift, streakId: 'b', deliveryId: 'b:1' }),
    'cooldown',
  );
  assert.equal(
    playback.enqueue({ ...gift, streakId: 'a', deliveryId: 'a:4', audience: {} }),
    'restricted',
  );
  time = 3100;
  assert.equal(playback.enqueue({ ...gift, streakId: 'b', deliveryId: 'b:1' }), 'queued');
  playback.enqueuePreview('voice.mp3');
  await settle();
  for (let index = 0; index < 5; index++) {
    audio.dispatchEvent(new Event('ended'));
    await settle();
  }
  assert.deepEqual(played, ['rose.mp3', 'rose.mp3', 'rose.mp3', 'rose.mp3', 'voice.mp3']);
});

test('Regalos: una cantidad grande respeta el límite compartido sin duplicar el lote parcial', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  const played = [];
  audio.play = async () => played.push(audio.src);
  const playback = createPlayback({
    audio,
    resolveClip: async (path) => path,
    onState() {},
  });
  t.after(() => playback.stop());
  playback.setRules(
    [],
    [
      {
        giftId: '5655',
        path: 'rose.mp3',
        enabled: true,
        volume: 65,
        cooldown: 0,
        audience: 'public',
      },
    ],
  );
  playback.enqueuePreview('voice.mp3');
  const gift = { giftId: '5655', deliveryId: 'batch', count: 10000 };
  assert.equal(playback.enqueue(gift), 'partial');
  assert.equal(playback.enqueue(gift), 'duplicate');
  assert.equal(playback.enqueue({ ...gift, deliveryId: 'next' }), 'full');
  for (const count of [0, -1, 1.5, '8', Infinity, 10001]) {
    assert.equal(playback.enqueue({ ...gift, deliveryId: 'invalid', count }), 'invalid');
  }
  await settle();
  for (let index = 0; index < 51; index++) {
    audio.dispatchEvent(new Event('ended'));
    await settle();
  }
  assert.deepEqual(played, ['voice.mp3', ...Array(50).fill('rose.mp3')]);
  assert.equal(playback.enqueue({ ...gift, deliveryId: 'next', count: 1 }), 'queued');
  playback.stop();
  await settle();
  assert.equal(played.length, 51, 'Cancelar no reproduce el siguiente clip pendiente');
});

async function independentSource(t) {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = testAudio();
  const giftAudio = testAudio();
  const chatPlayed = [];
  const giftsPlayed = [];
  audio.play = async () => chatPlayed.push(audio.src);
  giftAudio.play = async () => giftsPlayed.push(giftAudio.src);
  const data = {
    session: 'runtime',
    token: 'token',
    rules: [
      {
        creatorId: '10',
        emoteId: '20',
        path: 'sticker.mp3',
        enabled: true,
        volume: 40,
        cooldown: 0,
        audience: 'public',
      },
    ],
    giftRules: [
      {
        giftId: '5655',
        path: 'rose.mp3',
        enabled: true,
        volume: 70,
        cooldown: 0,
        audience: 'public',
      },
    ],
  };
  let settingsReads = 0;
  let cacheInstances = 0;
  const source = mountSoundSource(t, {
    createPlayback,
    audio,
    giftAudio,
    createClipCache: () => {
      cacheInstances++;
      return { resolve: async (path) => 'blob:' + path, clear() {} };
    },
    fetch: async (_, { headers }) => {
      if (headers[voiceClipHeader])
        return { blob: async () => new Blob(['voice']), ok: true };
      settingsReads++;
      return { ok: true, json: async () => data };
    },
  });
  await settle();
  source.emit({ type: 'audio-source', active: true });
  await settle();
  return {
    ...source,
    audio,
    giftAudio,
    chatPlayed,
    giftsPlayed,
    data,
    settingsReads: () => settingsReads,
    cacheInstances: () => cacheInstances,
    gift(count = 1, deliveryId = randomUUID()) {
      source.emit({ type: 'audio-live-gift', giftId: '5655', count, deliveryId });
    },
    sticker() {
      source.emit({ type: 'audio-live-emotes', creatorId: '10', ids: ['20'] });
    },
    voice() {
      source.emit({
        type: 'audio-voice-preview',
        clipId: randomUUID(),
        traceId: randomUUID(),
      });
    },
  };
}

test('La misma fuente reproduce regalos junto a voz y sticker, con el combo en orden', async (t) => {
  const source = await independentSource(t);
  source.voice();
  source.gift(3, 'combo');
  source.gift(3, 'combo');
  source.sticker();
  await settle();
  assert.equal(source.chatPlayed.length, 1);
  assert.deepEqual(source.giftsPlayed, ['blob:rose.mp3']);
  assert.equal(source.audio.volume, 1);
  assert.equal(source.giftAudio.volume, 0.7);
  const voiceUrl = source.audio.src;
  source.giftAudio.dispatchEvent(new Event('ended'));
  await settle();
  assert.equal(source.giftsPlayed.length, 2);
  assert.equal(source.audio.src, voiceUrl, 'El segundo regalo no interrumpe la voz');
  source.audio.dispatchEvent(new Event('ended'));
  await settle();
  assert.equal(source.audio.src, 'blob:sticker.mp3');
  assert.equal(source.giftAudio.src, 'blob:rose.mp3', 'Sticker y regalo suenan juntos');
  source.giftAudio.dispatchEvent(new Event('ended'));
  await settle();
  source.giftAudio.dispatchEvent(new Event('ended'));
  await settle();
  assert.equal(source.giftsPlayed.length, 3, 'El combo no se duplica');
  assert.equal(source.chatPlayed.length, 2);
  assert.equal(source.settingsReads(), 2);
  assert.equal(source.sockets.length, 1);
  assert.equal(source.cacheInstances(), 1);
});

test('Actualizar reglas de un canal no cancela el audio ni los pendientes del otro', async (t) => {
  const source = await independentSource(t);
  source.voice();
  source.sticker();
  source.gift(2);
  await settle();
  const voiceUrl = source.audio.src;
  source.data.giftRules[0] = { ...source.data.giftRules[0], path: 'new-rose.mp3' };
  source.emit({ type: 'audio-rules-changed' });
  await settle();
  assert.equal(source.audio.src, voiceUrl);
  source.gift();
  await settle();
  assert.equal(source.giftAudio.src, 'blob:new-rose.mp3');
  source.audio.dispatchEvent(new Event('ended'));
  await settle();
  assert.equal(source.audio.src, 'blob:sticker.mp3', 'Conserva el sticker pendiente');
  source.data.rules[0] = { ...source.data.rules[0], volume: 60 };
  source.emit({ type: 'audio-rules-changed' });
  await settle();
  assert.equal(source.giftAudio.src, 'blob:new-rose.mp3');
  source.giftAudio.dispatchEvent(new Event('ended'));
  await settle();
  assert.deepEqual(source.giftsPlayed, ['blob:rose.mp3', 'blob:new-rose.mp3']);
});

test('Actualizar otro regalo conserva la aceptación del combo durante su cooldown', async (t) => {
  const source = await independentSource(t);
  source.data.giftRules = [
    { ...source.data.giftRules[0], cooldown: 30 },
    { ...source.data.giftRules[0], giftId: '2' },
  ];
  source.emit({ type: 'audio-rules-changed' });
  await settle();
  const gift = { type: 'audio-live-gift', giftId: '5655', streakId: 'combo', count: 1 };
  source.emit({ ...gift, deliveryId: 'one' });
  await settle();
  source.data.giftRules[1] = { ...source.data.giftRules[1], volume: 80 };
  source.emit({ type: 'audio-rules-changed' });
  await settle();
  source.emit({ ...gift, deliveryId: 'two' });
  assert.match(source.elements.get('#last-sticker').textContent, /Audio enviado/);
  await settle();
  assert.equal(source.giftsPlayed.length, 2);
  source.emit({ ...gift, streakId: 'new-combo', deliveryId: 'three' });
  assert.match(source.elements.get('#last-sticker').textContent, /tiempo de espera/);
  source.data.giftRules[0] = { ...source.data.giftRules[0], enabled: false };
  source.emit({ type: 'audio-rules-changed' });
  await settle();
  source.emit({ ...gift, deliveryId: 'four' });
  assert.match(source.elements.get('#last-sticker').textContent, /pausa/);
  source.data.giftRules[0] = { ...source.data.giftRules[0], enabled: true };
  source.emit({ type: 'audio-rules-changed' });
  await settle();
  source.emit({ ...gift, deliveryId: 'five' });
  assert.match(source.elements.get('#last-sticker').textContent, /tiempo de espera/);
});

test('Reintentar un MP3 expulsado por el otro canal vuelve a resolver una URL válida', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const { createClipCache } =
    await import('../public/overlays/emote-sounds/clip-cache.js');
  const valid = new Set();
  const downloads = [];
  let sequence = 0;
  const cache = createClipCache(
    async (path) => {
      downloads.push(path);
      return { size: 128 };
    },
    {
      createObjectURL() {
        const url = `blob:${++sequence}`;
        valid.add(url);
        return url;
      },
      revokeObjectURL: (url) => valid.delete(url),
    },
  );
  const giftAudio = testAudio();
  const chatAudio = testAudio();
  const states = [];
  let blocked = true;
  giftAudio.play = async () => {
    if (blocked) throw new DOMException('autoplay', 'NotAllowedError');
    if (!valid.has(giftAudio.src)) throw new Error('URL revocada');
  };
  const gifts = createPlayback({
    audio: giftAudio,
    resolveClip: cache.resolve,
    onState: (state) => states.push(state),
  });
  const chat = createPlayback({
    audio: chatAudio,
    resolveClip: cache.resolve,
    onState() {},
  });
  t.after(() => {
    gifts.stop();
    chat.stop();
    cache.clear();
  });
  const rule = { enabled: true, volume: 65, cooldown: 0, audience: 'public' };
  gifts.setRules([], [{ ...rule, giftId: '5655', path: 'rose.mp3' }]);
  chat.setRules(
    ['a', 'b', 'c', 'd'].map((id) => ({
      ...rule,
      creatorId: '10',
      emoteId: id,
      path: id,
    })),
  );
  gifts.enqueue({ giftId: '5655', count: 2 });
  await settle();
  assert.deepEqual(states, ['blocked']);
  for (const id of ['a', 'b', 'c', 'd']) {
    chat.enqueue({ creatorId: '10', ids: [id] });
    await settle();
    chatAudio.dispatchEvent(new Event('ended'));
    await settle();
  }
  assert.equal(valid.has('blob:1'), false);
  blocked = false;
  assert.equal(gifts.retryPlayback(), true);
  await settle();
  assert.deepEqual(states, ['blocked', 'playing']);
  giftAudio.dispatchEvent(new Event('ended'));
  await settle();
  assert.deepEqual(states, ['blocked', 'playing', 'playing']);
  assert.deepEqual(downloads, ['rose.mp3', 'a', 'b', 'c', 'd', 'rose.mp3']);
});

test('Reintentar una voz bloqueada reutiliza el audio preparado sin canjearlo otra vez', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = testAudio();
  let blocked = true;
  let prepared = 0;
  const released = [];
  audio.play = async () => {
    if (blocked) throw new DOMException('autoplay', 'NotAllowedError');
  };
  const playback = createPlayback({
    audio,
    onState() {},
    prepareVoice: async () => {
      prepared++;
      return 'blob:voice';
    },
    releaseVoice: (url) => released.push(url),
    resolveClip: async () => {
      throw new Error('La voz ya está preparada');
    },
  });
  t.after(() => playback.stop());
  playback.enqueuePreview('voice-preview:ticket');
  await settle();
  assert.deepEqual(released, []);
  blocked = false;
  assert.equal(playback.retryPlayback(), true);
  await settle();
  assert.equal(audio.src, 'blob:voice');
  assert.equal(prepared, 1);
  audio.dispatchEvent(new Event('ended'));
  await settle();
  assert.deepEqual(released, ['blob:voice']);
});

test('Un canal bloqueado permite reproducir el otro y reintentar sin perder su cola', async (t) => {
  const source = await independentSource(t);
  let blocked = true;
  source.giftAudio.play = async () => {
    if (blocked) throw new DOMException('autoplay', 'NotAllowedError');
    source.giftsPlayed.push(source.giftAudio.src);
  };
  source.gift(2);
  await settle();
  source.sticker();
  await settle();
  assert.deepEqual(source.chatPlayed, ['blob:sticker.mp3']);
  assert.equal(source.elements.get('#retry-audio').hidden, false);
  assert.match(source.elements.get('[role="status"]').textContent, /bloqueó/);
  blocked = false;
  source.elements.get('#retry-audio').dispatchEvent(new Event('click'));
  await settle();
  assert.deepEqual(source.giftsPlayed, ['blob:rose.mp3']);
  assert.equal(source.audio.src, 'blob:sticker.mp3');
  source.giftAudio.dispatchEvent(new Event('ended'));
  await settle();
  assert.equal(source.giftsPlayed.length, 2);
});

test('La cola llena de regalos no ocupa espacio en la cola de stickers y voces', async (t) => {
  const source = await independentSource(t);
  source.gift(52);
  assert.match(source.elements.get('#last-sticker').textContent, /parte del combo/);
  source.sticker();
  await settle();
  assert.deepEqual(source.chatPlayed, ['blob:sticker.mp3']);
  assert.deepEqual(source.giftsPlayed, ['blob:rose.mp3']);
  source.giftAudio.dispatchEvent(new Event('error'));
  await settle();
  assert.equal(source.giftsPlayed.length, 2);
  assert.equal(source.audio.src, 'blob:sticker.mp3');
});

test('Desconectar, perder la fuente o cerrar la página detiene ambos canales y sus colas', async (t) => {
  for (const reason of ['live', 'inactive', 'socket', 'pagehide']) {
    await t.test(reason, async (t) => {
      const source = await independentSource(t);
      source.sticker();
      source.sticker();
      source.gift(2);
      await settle();
      if (reason === 'live') source.emit({ type: 'status', state: 'disconnected' });
      if (reason === 'inactive') source.emit({ type: 'audio-source', active: false });
      if (reason === 'socket') source.sockets[0].onclose({ code: 1006 });
      if (reason === 'pagehide') source.window.dispatchEvent(new Event('pagehide'));
      assert.equal(source.audio.src, undefined);
      assert.equal(source.giftAudio.src, undefined);
      source.audio.dispatchEvent(new Event('ended'));
      source.giftAudio.dispatchEvent(new Event('ended'));
      await settle();
      assert.equal(source.chatPlayed.length, 1);
      assert.equal(source.giftsPlayed.length, 1);
    });
  }
});

function testAudio() {
  const audio = new EventTarget();
  audio.pause = audio.load = () => {};
  audio.removeAttribute = () => {
    delete audio.src;
  };
  audio.play = async () => {};
  return audio;
}

function mountSoundSource(
  t,
  { createPlayback, audio = testAudio(), giftAudio = testAudio(), ...overrides },
) {
  const elements = new Map();
  const debug = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, new EventTarget());
      return elements.get(selector);
    },
  };
  const window = new EventTarget();
  t.after(() => window.dispatchEvent(new Event('pagehide')));
  const sockets = [];
  runInNewContext(sourceScript, {
    liveVoiceClipPrefix,
    previewVoiceClipPrefix,
    isVoiceTraceId,
    voiceClipHeader,
    traceVoice,
    createClipCache: () => ({ resolve: async (path) => 'blob:' + path, clear() {} }),
    createPlayback,
    location: {
      origin: 'http://127.0.0.1:3000',
      search: '?overlay=id&key=key&debug=1',
      hash: '',
    },
    URL,
    URLSearchParams,
    AbortController,
    window,
    document: {
      querySelector: (selector) => {
        if (selector === '#debug') return debug;
        return selector === '#gift-audio' ? giftAudio : audio;
      },
    },
    WebSocket: class {
      constructor(url) {
        this.url = url;
        sockets.push(this);
      }
      close() {
        this.closed = true;
      }
    },
    setTimeout,
    clearTimeout,
    ...overrides,
  });
  return {
    elements,
    sockets,
    window,
    emit(event) {
      sockets.at(-1).onmessage({ data: JSON.stringify(event) });
    },
  };
}

test('La fuente de prueba distingue un sticker recibido sin regla y permite oír un MP3 guardado', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  const played = [];
  audio.play = async () => played.push(audio.src);
  const rules = [
    {
      creatorId: 'demo',
      emoteId: 'demo',
      path: 'demo.mp3',
      enabled: true,
      volume: 65,
      cooldown: 0,
    },
  ];
  const { elements, emit } = mountSoundSource(t, {
    createPlayback,
    audio,
    fetch: async () => ({
      ok: true,
      json: async () => ({
        session: 'session',
        token: 'token',
        rules,
      }),
    }),
  });
  await settle();
  emit({ type: 'status', state: 'connected', username: 'ari' });
  emit({ type: 'audio-source', active: true });
  await settle();
  assert.match(elements.get('#live-status').textContent, /@ari/);
  assert.match(elements.get('[role="status"]').textContent, /Falta asignar/);
  emit({ type: 'audio-live-emotes', creatorId: '10', ids: ['20'] });
  assert.match(elements.get('#last-sticker').textContent, /20.*Sin audio asignado/);
  assert.deepEqual(played, []);

  elements.get('#test-audio').dispatchEvent(new Event('click'));
  await settle();
  assert.deepEqual(played, ['blob:demo.mp3']);
  audio.dispatchEvent(new Event('ended'));

  rules.push({
    ...rules[0],
    creatorId: '10',
    emoteId: '20',
    path: 'ari.mp3',
    audience: 'public',
  });
  emit({ type: 'audio-rules-changed' });
  await settle();
  emit({ type: 'audio-emotes', creatorId: '10', ids: ['20'] });
  await settle();
  assert.deepEqual(played, ['blob:demo.mp3']);
  emit({ type: 'audio-live-emotes', creatorId: '10', ids: ['20'] });
  await settle();
  assert.match(elements.get('#last-sticker').textContent, /20.*Audio enviado/);
  assert.deepEqual(played, ['blob:demo.mp3', 'blob:ari.mp3']);
});

function mountSoundConnection(t, fetch) {
  const timers = new Map();
  const source = mountSoundSource(t, {
    createPlayback: () => ({
      setRules() {},
      stop() {},
    }),
    fetch,
    Math: { min: Math.min, random: () => 0.5 },
    setTimeout(callback, delay) {
      const id = Symbol();
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
  });
  return {
    ...source,
    timers,
    async runRetry(expectedDelay) {
      assert.equal(timers.size, 1);
      const [id, { callback, delay }] = timers.entries().next().value;
      assert.equal(delay, expectedDelay);
      timers.delete(id);
      callback();
      await settle();
    },
  };
}

test('Sonidos espacia cierres 4401 tras el upgrade y recupera el mismo enlace privado', async (t) => {
  let session = 'expired';
  const requests = [];
  const source = mountSoundConnection(t, async (url, options) => {
    requests.push([url.pathname, options.headers.Authorization, options.credentials]);
    return {
      ok: true,
      json: async () => ({ session, token: session + '-token', rules: [] }),
    };
  });
  await settle();

  const delays = [1125, 2250, 4500, 9000, 9000, 9000];
  for (const [index, delay] of delays.entries()) {
    const socket = source.sockets.at(-1);
    socket.onopen?.();
    source.emit({ type: 'audio-source', active: 'true' });
    socket.onclose({ code: 4401 });
    assert.match(source.elements.get('[role="status"]').textContent, /mismo enlace/);
    if (index === delays.length - 1) session = 'current';
    await source.runRetry(delay);
  }

  assert.equal(source.sockets.length, 7);
  assert.equal(requests.length, 7);
  for (const request of requests) {
    assert.deepEqual(request, ['/api/overlay-source/id/sounds', 'Bearer key', 'omit']);
  }
  const recovered = source.sockets.at(-1);
  assert.equal(recovered.url.searchParams.get('session'), 'current');
  assert.equal(recovered.url.searchParams.get('token'), 'current-token');
  recovered.onopen?.();
  source.emit({ type: 'audio-source', active: false });
  assert.match(source.elements.get('[role="status"]').textContent, /En espera/);
  assert.equal(source.timers.size, 0);
  source.emit({ type: 'audio-source', active: true });
  await settle();
  assert.match(source.elements.get('[role="status"]').textContent, /Fuente activa/);
  recovered.onclose({ code: 1006 });
  await source.runRetry(1125);
});

test('El canal de Sonidos en espera confirma la sesión y 4403 informa el rechazo de origen', async (t) => {
  const source = mountSoundConnection(t, async () => ({
    ok: true,
    json: async () => ({ session: 'session', token: 'token' }),
  }));
  await settle();
  source.sockets.at(-1).onclose({ code: 4401 });
  await source.runRetry(1125);
  source.emit({ type: 'audio-source', active: false });
  source.sockets.at(-1).onclose({ code: 1006 });
  await source.runRetry(1125);

  source.sockets.at(-1).onclose({ code: 4403, reason: 'dato no confiable' });
  assert.match(source.elements.get('[role="status"]').textContent, /rechazó el origen/);
  assert.doesNotMatch(source.elements.get('[role="status"]').textContent, /no confiable/);
  assert.equal(source.timers.size, 0);
});

test('Sonidos cancela la lectura al salir e ignora eventos del socket anterior al restaurar', async (t) => {
  const response = {
    ok: true,
    json: async () => ({ session: 'session', token: 'token' }),
  };
  const requests = [];
  let finish;
  const source = mountSoundConnection(t, async (_, { signal }) => {
    requests.push(signal);
    if (requests.length === 1) return response;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  await settle();
  const [previous] = source.sockets;

  source.window.dispatchEvent(new Event('pagehide'));
  assert.equal(previous.closed, true);
  const restored = Object.assign(new Event('pageshow'), { persisted: true });
  source.window.dispatchEvent(restored);
  previous.onmessage({ data: '{"type":"audio-source","active":true}' });
  previous.onclose({ code: 4401 });
  assert.equal(requests.length, 2);
  assert.equal(requests[1].aborted, false);
  assert.equal(source.timers.size, 0);

  source.window.dispatchEvent(new Event('pagehide'));
  assert.equal(requests[1].aborted, true);
  finish(response);
  await settle();
  assert.equal(source.sockets.length, 1);
});

test('Sonidos distingue reproducción de voz LIVE y bloqueo de la prueba manual', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const { createClipCache } =
    await import('../public/overlays/emote-sounds/clip-cache.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  let blocked = false;
  audio.play = async () => {
    if (blocked) throw new DOMException('autoplay', 'NotAllowedError');
  };
  const requests = [];
  const traces = [];
  t.mock.method(console, 'info', (line) => traces.push(JSON.parse(line)));
  const { emit } = mountSoundSource(t, {
    createPlayback,
    createClipCache,
    audio,
    fetch: async (url, { headers }) => {
      const clip = headers[voiceClipHeader];
      if (clip) {
        assert.equal(url.search, '');
        assert.match(url.pathname, /\/sounds\/voice$/);
        requests.push(clip);
        return new Response('mp3', { headers: { 'Content-Type': 'audio/mpeg' } });
      }
      return Response.json({ session: 'session', token: 'token', rules: [] });
    },
  });
  await settle();
  emit({ type: 'audio-source', active: true });
  await settle();

  const liveTrace = randomUUID();
  const manualTrace = randomUUID();
  const clipId = randomUUID();
  const ticket = 'fixture-ticket-not-for-logs';
  emit({ type: 'audio-voice-live', ticket });
  emit({ type: 'audio-voice-preview', clipId });
  await settle();
  assert.deepEqual(requests, []);
  emit({ type: 'audio-voice-live', traceId: liveTrace, ticket });
  await settle();
  audio.dispatchEvent(new Event('ended'));
  blocked = true;
  emit({ type: 'audio-voice-preview', traceId: manualTrace, clipId });
  await settle();

  assert.deepEqual(requests, ['voice-live:' + ticket, 'voice-preview:' + clipId]);
  assert.deepEqual(
    traces.map(({ flow, traceId, stage, outcome }) => [flow, traceId, stage, outcome]),
    [
      ['live', liveTrace, 'queue', 'queued'],
      ['live', liveTrace, 'playback', 'started'],
      ['manual-source', manualTrace, 'queue', 'queued'],
      ['manual-source', manualTrace, 'playback', 'blocked'],
    ],
  );
  assert.equal(JSON.stringify(traces).includes(ticket), false);
  assert.equal(JSON.stringify(traces).includes(clipId), false);
});

test('La fuente canjea una ráfaga de siete voces antes de reproducirlas y conserva su orden', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  const played = [];
  audio.play = async () => played.push(audio.src);
  const requested = [];
  let nextUrl = 0;
  const source = mountSoundSource(t, {
    createPlayback,
    audio,
    URL: Object.assign(class extends URL {}, {
      createObjectURL: () => `blob:voice-${++nextUrl}`,
      revokeObjectURL() {},
    }),
    fetch: async (_url, { headers }) => {
      if (headers[voiceClipHeader]) {
        requested.push(headers[voiceClipHeader]);
        return new Response('mp3');
      }
      return Response.json({ session: 'session', token: 'token', rules: [] });
    },
  });
  await settle();
  source.emit({ type: 'audio-source', active: true });
  await settle();
  for (let index = 0; index < 7; index++)
    source.emit({
      type: 'audio-voice-live',
      traceId: randomUUID(),
      ticket: `ticket-${index}`,
    });
  await settle();
  assert.deepEqual(
    requested,
    Array.from({ length: 7 }, (_, index) => `voice-live:ticket-${index}`),
  );
  for (let index = 0; index < 7; index++) {
    assert.equal(played.length, index + 1);
    audio.dispatchEvent(new Event('ended'));
    await settle();
  }
  assert.deepEqual(
    played,
    Array.from({ length: 7 }, (_, index) => `blob:voice-${index + 1}`),
  );
});

test('La cola compartida rechaza el evento 52 sin desplazar voces ni activar cooldown', async () => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  audio.play = async () => {};
  const requested = [];
  const outcomes = [];
  const playback = createPlayback({
    audio,
    prepareVoice: (path) => {
      requested.push(path);
      return Promise.resolve(path);
    },
    releaseVoice() {},
    resolveClip: async (path) => path,
    onState() {},
    onTrace: (_trace, stage, outcome) => outcomes.push([stage, outcome]),
  });
  playback.setRules([
    {
      creatorId: 'creator',
      emoteId: 'sticker',
      path: 'sticker.mp3',
      enabled: true,
      audience: 'public',
      volume: 100,
      cooldown: 30,
    },
  ]);
  for (let index = 0; index < 51; index++)
    assert.equal(
      playback.enqueuePreview(`voice-${index}`, { traceId: `${index}` }),
      true,
    );
  assert.equal(playback.enqueuePreview('voice-51', { traceId: '51' }), false);
  assert.equal(requested.length, 51);
  assert.deepEqual(outcomes.at(-1), ['queue', 'full']);
  assert.equal(playback.enqueue({ creatorId: 'creator', ids: ['sticker'] }), 'full');
  await settle();
  audio.dispatchEvent(new Event('ended'));
  await settle();
  assert.equal(playback.enqueue({ creatorId: 'creator', ids: ['sticker'] }), 'queued');
  playback.stop();
});

test('Emotes: aplica volumen, cooldown y cola acotada sin mezclar creadores', async () => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const requests = [];
  const played = [];
  const audio = new EventTarget();
  audio.pause = () => {};
  audio.removeAttribute = () => {};
  audio.load = () => {};
  audio.play = async () => played.push({ url: audio.src, volume: audio.volume });
  let time = 5000;
  const playback = createPlayback({
    audio,
    now: () => time,
    resolveClip: async (path) => {
      requests.push(path);
      return path;
    },
    onState: () => {},
  });
  const rule = {
    creatorId: '1',
    emoteId: '2',
    path: '/first.mp3',
    volume: 35,
    cooldown: 3,
    enabled: true,
    audience: 'public',
  };
  playback.setRules([rule, { ...rule, emoteId: '3', cooldown: 0, path: '/next.mp3' }]);
  assert.equal(playback.enqueue({ creatorId: '99', ids: ['2'] }), 'unassigned');
  playback.enqueue({ creatorId: '1', ids: ['9', '2', '3'] });
  assert.equal(playback.enqueue({ creatorId: '1', ids: ['2'] }), 'cooldown');
  for (let index = 0; index < 5; index++)
    playback.enqueue({ creatorId: '1', ids: ['3'] });
  assert.deepEqual(requests, ['/first.mp3']);
  await Promise.resolve();
  assert.deepEqual(played, [{ url: '/first.mp3', volume: 0.35 }]);
  for (let index = 0; index < 5; index++) {
    audio.dispatchEvent(new Event('ended'));
    await Promise.resolve();
  }
  assert.equal(requests.length, 6);
  time += 4000;
  playback.setRules([{ ...rule, enabled: false }]);
  assert.equal(playback.enqueue({ creatorId: '1', ids: ['2'] }), 'paused');
  assert.equal(requests.length, 6);
  playback.enqueue({ creatorId: '1', ids: ['2'], test: true });
  assert.equal(requests.length, 7);
  playback.stop();
  await Promise.resolve();
  assert.equal(played.length, 6);
});

test('El reintento manual reproduce incluso tras vencer el intento automático', async () => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const states = [];
  const audio = new EventTarget();
  let now = 1000;
  let blocked = true;
  audio.pause = () => {};
  audio.removeAttribute = () => {};
  audio.load = () => {};
  audio.play = async () => {
    if (blocked) throw new DOMException('Se necesita un clic', 'NotAllowedError');
  };
  const playback = createPlayback({
    audio,
    now: () => now,
    resolveClip: async (path) => path,
    onState: (state) => states.push(state),
  });
  const rule = {
    creatorId: '1',
    emoteId: '2',
    enabled: true,
    audience: 'public',
    volume: 60,
    cooldown: 0,
    path: '/a.mp3',
  };
  playback.setRules([{ ...rule, volume: 0 }]);
  assert.equal(playback.enqueue({ creatorId: '1', ids: ['2'] }), 'muted');
  playback.setRules([rule]);
  assert.equal(playback.enqueue({ creatorId: '1', ids: ['2'] }), 'queued');
  await new Promise(setImmediate);
  assert.deepEqual(states, ['blocked']);

  now += 9000;
  blocked = false;
  assert.equal(playback.retryPlayback(), true);
  await new Promise(setImmediate);
  assert.deepEqual(states, ['blocked', 'playing']);
  playback.stop();
});

test('El reproductor respeta la audiencia y deduplica solo después de autorizar', async () => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  audio.play = async () => {};
  const playback = createPlayback({
    audio,
    resolveClip: async (path) => path,
    onState: () => {},
  });
  const rule = { creatorId: '10', emoteId: '20', enabled: true, volume: 65, cooldown: 0 };
  const event = { creatorId: '10', ids: ['20'] };

  for (const [audience, viewer, expected] of [
    [undefined, {}, 'restricted'],
    ['public', {}, 'queued'],
    ['moderators', { subscriber: true }, 'restricted'],
    ['moderators', { moderator: true }, 'queued'],
    ['subscribers', { moderator: true }, 'restricted'],
    ['subscribers', { subscriber: true }, 'queued'],
    ['moderators_and_subscribers', { subscriber: true }, 'queued'],
    ['fan_club', { moderator: true, fanLevel: 19 }, 'restricted'],
    ['fan_club', { fanLevel: 20 }, 'queued'],
    ['fan_club', { fanLevel: 21 }, 'queued'],
    ['moderators_and_fan_club', { moderator: true }, 'queued'],
    ['moderators_and_fan_club', { fanLevel: 20 }, 'queued'],
    ['moderators_and_fan_club', { subscriber: true, fanLevel: 19 }, 'restricted'],
    ['subscribers_and_fan_club', { subscriber: true }, 'queued'],
    ['subscribers_and_fan_club', { fanLevel: 20 }, 'queued'],
    ['subscribers_and_fan_club', { moderator: true }, 'restricted'],
    ['moderators_and_subscribers_and_fan_club', { moderator: true }, 'queued'],
    ['moderators_and_subscribers_and_fan_club', { subscriber: true }, 'queued'],
    ['moderators_and_subscribers_and_fan_club', { fanLevel: 20 }, 'queued'],
    ['moderators_and_subscribers_and_fan_club', { fanLevel: 19 }, 'restricted'],
  ]) {
    playback.setRules([{ ...rule, audience, minimumFanLevel: 20 }]);
    assert.equal(playback.enqueue({ ...event, audience: viewer }), expected);
  }

  playback.setRules([{ ...rule, audience: 'fan_club', minimumFanLevel: 20 }]);
  const duplicate = { ...event, deliveryId: '42:150' };
  assert.equal(playback.enqueue(duplicate), 'restricted');
  assert.equal(playback.enqueue({ ...duplicate, audience: { fanLevel: 20 } }), 'queued');
  assert.equal(
    playback.enqueue({ ...duplicate, audience: { fanLevel: 20 } }),
    'duplicate',
  );
  assert.equal(playback.enqueue({ ...event, test: true }), 'queued');
  playback.stop();
});

test('La fuente reutiliza los MP3, limita memoria y descarta descargas tras desconectar', async () => {
  const { createClipCache } =
    await import('../public/overlays/emote-sounds/clip-cache.js');
  const downloads = [];
  const released = [];
  const cache = createClipCache(
    async (path) => {
      downloads.push(path);
      return { size: 128, path };
    },
    {
      createObjectURL: (blob) => blob.path,
      revokeObjectURL: (url) => released.push(url),
    },
  );
  const signal = new AbortController().signal;
  for (const path of ['a', 'b', 'c', 'd', 'a', 'e']) await cache.resolve(path, signal);
  assert.deepEqual(downloads, ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(released, ['b']);
  const pending = cache.resolve('f', signal);
  cache.clear();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.deepEqual(released, ['b', 'c', 'd', 'a', 'e']);
});

test('Los dos canales comparten una descarga y cancelar uno conserva el MP3 para el otro', async () => {
  const { createClipCache } =
    await import('../public/overlays/emote-sounds/clip-cache.js');
  let complete;
  let downloadSignal;
  let downloads = 0;
  const released = [];
  const cache = createClipCache(
    (_, signal) => {
      downloads++;
      downloadSignal = signal;
      return new Promise((resolve) => {
        complete = resolve;
      });
    },
    {
      createObjectURL: () => 'blob:shared',
      revokeObjectURL: (url) => released.push(url),
    },
  );
  const chat = new AbortController();
  const gifts = new AbortController();
  const chatClip = cache.resolve('shared.mp3', chat.signal);
  const giftClip = cache.resolve('shared.mp3', gifts.signal);
  const cancelled = assert.rejects(chatClip, { name: 'AbortError' });
  chat.abort();
  await cancelled;
  assert.equal(downloads, 1);
  assert.equal(downloadSignal.aborted, false);
  complete({ size: 128 });
  assert.equal(await giftClip, 'blob:shared');
  assert.equal(await cache.resolve('shared.mp3', gifts.signal), 'blob:shared');
  assert.equal(downloads, 1);
  cache.clear();
  assert.deepEqual(released, ['blob:shared']);
});

test('Cancelar ambos canales aborta la descarga compartida y permite volver a pedir el archivo', async () => {
  const { createClipCache } =
    await import('../public/overlays/emote-sounds/clip-cache.js');
  const downloads = [];
  const cache = createClipCache(
    (_, signal) =>
      new Promise((resolve, reject) => {
        downloads.push({ signal, resolve });
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('Cancelado', 'AbortError')),
          { once: true },
        );
      }),
    { createObjectURL: () => 'blob:retry', revokeObjectURL() {} },
  );
  const chat = new AbortController();
  const gifts = new AbortController();
  const chatClip = cache.resolve('shared.mp3', chat.signal);
  const giftClip = cache.resolve('shared.mp3', gifts.signal);
  const cancelled = Promise.all([
    assert.rejects(chatClip, { name: 'AbortError' }),
    assert.rejects(giftClip, { name: 'AbortError' }),
  ]);
  chat.abort();
  gifts.abort();
  await cancelled;
  assert.equal(downloads.length, 1);
  assert.equal(downloads[0].signal.aborted, true);
  const retry = cache.resolve('shared.mp3', new AbortController().signal);
  downloads[1].resolve({ size: 128 });
  assert.equal(await retry, 'blob:retry');
  cache.clear();
});
