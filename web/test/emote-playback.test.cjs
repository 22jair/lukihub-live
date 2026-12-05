const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');

test('La fuente de prueba distingue un sticker recibido sin regla y permite oír un MP3 guardado', async (t) => {
  const { createPlayback } = await import('../public/overlays/emote-sounds/playback.js');
  const audio = new EventTarget();
  audio.pause = audio.load = audio.removeAttribute = () => {};
  const played = [];
  audio.play = async () => played.push(audio.src);
  const elements = new Map();
  const debug = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, new EventTarget());
      return elements.get(selector);
    },
  };
  const window = new EventTarget();
  t.after(() => window.dispatchEvent(new Event('pagehide')));
  const view = readFileSync(
    join(__dirname, '../public/overlays/emote-sounds/source.js'),
    'utf8',
  );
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
  let socket;
  runInNewContext(view.replace(/^import .*;\r?\n/gm, ''), {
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
    document: { querySelector: (selector) => (selector === '#debug' ? debug : audio) },
    WebSocket: class {
      constructor() {
        socket = this;
      }
      close() {}
    },
    setTimeout,
    clearTimeout,
    fetch: async () => ({
      ok: true,
      json: async () => ({
        session: 'session',
        token: 'token',
        rules,
      }),
    }),
  });
  const settle = () => new Promise(setImmediate);
  await settle();
  function emit(data) {
    socket.onmessage({ data: JSON.stringify(data) });
  }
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
  assert.equal(requests.length, 5);
  time += 4000;
  playback.setRules([{ ...rule, enabled: false }]);
  assert.equal(playback.enqueue({ creatorId: '1', ids: ['2'] }), 'paused');
  assert.equal(requests.length, 5);
  playback.enqueue({ creatorId: '1', ids: ['2'], test: true });
  assert.equal(requests.length, 6);
  playback.stop();
  await Promise.resolve();
  assert.equal(played.length, 5);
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
