const assert = require('node:assert/strict');
const test = require('node:test');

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
  };
  playback.setRules([rule, { ...rule, emoteId: '3', cooldown: 0, path: '/next.mp3' }]);
  playback.enqueue({ creatorId: '99', ids: ['2'] });
  playback.enqueue({ creatorId: '1', ids: ['9', '2', '3'] });
  playback.enqueue({ creatorId: '1', ids: ['2'] });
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
  playback.enqueue({ creatorId: '1', ids: ['2'] });
  assert.equal(requests.length, 5);
  playback.enqueue({ creatorId: '1', ids: ['2'], test: true });
  assert.equal(requests.length, 6);
  playback.stop();
  await Promise.resolve();
  assert.equal(played.length, 5);
});

test('La fuente reutiliza los MP3, limita memoria y descarta descargas tras desconectar', async () => {
  const { createClipCache } = await import('../public/overlays/emote-sounds/clip-cache.js');
  const downloads = [];
  const released = [];
  const cache = createClipCache(async path => {
    downloads.push(path);
    return {size: 128, path};
  }, {createObjectURL: blob => blob.path, revokeObjectURL: url => released.push(url)});
  const signal = new AbortController().signal;
  for (const path of ['a','b','c','d','a','e']) await cache.resolve(path,signal);
  assert.deepEqual(downloads,['a','b','c','d','e']);
  assert.deepEqual(released,['b']);
  const pending = cache.resolve('f',signal);
  cache.clear();
  await assert.rejects(pending, {name:'AbortError'});
  assert.deepEqual(released,['b','c','d','a','e']);
});
