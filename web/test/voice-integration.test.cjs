const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createModuleLoader } = require('./load-typescript.cjs');
const {
  chatVoices,
  voiceCommandPrefix,
  getChatVoice,
  getVoiceByCommand,
  defaultVoiceAvatar,
  getVoiceAvatar,
} = require('../public/shared/chat-voices.mjs');

const voice = {
  key: 'fixture',
  provider: 'another',
  voiceId: 'opaque-id',
  command: 'fixture',
  label: 'Fixture',
};
const trace = () => ({ flow: 'panel', traceId: randomUUID() });

function service(
  fetch,
  provider = {
    apiKeyEnv: 'ANOTHER_KEY',
    contentType: 'audio/mpeg',
    buildRequest: (text, selected, key) => ({
      url: 'https://another.example/tts',
      init: {
        method: 'POST',
        headers: { 'x-api-key': key },
        body: JSON.stringify({ text, speaker: selected.voiceId }),
      },
    }),
  },
  env = { ANOTHER_KEY: 'private-key' },
) {
  return createModuleLoader(
    { Response, process: { env }, fetch },
    {
      'server-only': {},
      './providers/registry': {
        getVoiceProvider: (id) => (id === 'another' ? provider : null),
      },
    },
  ).load('../src/features/chat-voice/synthesis.ts');
}

test('cada voz del catálogo resuelve su comando; los desconocidos nunca eligen otra voz', () => {
  for (const item of chatVoices) {
    assert.equal(getChatVoice(item.key), item);
    assert.equal(
      getVoiceByCommand(
        voiceCommandPrefix.exec(' !' + item.command.toUpperCase() + ' hola')[1],
      ),
      item,
    );
    assert.equal(voiceCommandPrefix.test('!' + item.command + 'otro hola'), false);
  }
  assert.equal(getVoiceByCommand('desconocido'), null);
  assert.equal(getChatVoice('__proto__'), null);
});

test('cada voz del catálogo tiene un avatar público asociado', () => {
  for (const item of chatVoices) {
    assert.match(item.avatar, /^\/voice-avatars\/[a-z0-9_]+\.webp$/);
    assert.equal(
      fs.existsSync(path.join(__dirname, '..', 'public', item.avatar.slice(1))),
      true,
      item.key,
    );
  }
});

test('una voz sin avatar usa la imagen predeterminada', () => {
  assert.equal(getVoiceAvatar({}), defaultVoiceAvatar);
  assert.equal(defaultVoiceAvatar, '/voice-avatars/default.png');
  assert.equal(
    fs.existsSync(path.join(__dirname, '..', 'public', defaultVoiceAvatar.slice(1))),
    true,
  );
});

test('las voces nuevas conservan los IDs y comandos solicitados', () => {
  for (const [key, command, voiceId] of [
    ['goku', 'vgk', '9f850ee9ada24b20a6866825eaefd3f8'],
    ['mickey_mouse', 'vmm', 'a73c21076a8b47b7a17883ccb8a3e3a4'],
    ['barney', 'vbn', '3c7dc89e37cc4907a7262df3cda01686'],
    ['keiko_fujimori', 'vkf', '6def7fecbc9b49da95364466ae696879'],
    ['alberto_fujimori', 'vaf', '1c16c9b955c64fd2821d83b35614abd3'],
    ['el_chavo', 'vchavo', '2b16da21d37b4398add33a2a6d8e420e'],
    ['kiko', 'vkiko', 'b6c810ebace844ada275e90cf1aab35c'],
    ['bart_simpson', 'vbs', '8c367f956a4c426c8382cf1517d9dea4'],
    ['bob_esponja', 'vbe', 'd7a0824746854b5f894014f1fee7c83f'],
    ['porky', 'vporky', '322311dc351c41a098731cd3466dc994'],
    ['pablo_backyardigans', 'vpb', 'd4d6eb46bce24ae58d247739d01f609a'],
    ['bad_bunny', 'vbb', '157fdeace1564ef59edfdceea2529e7d'],
    ['bad_bunny_musica', 'vbbm', '6b95e07214b745f68086b82f1a817315'],
    ['minions', 'vmn', '1869128dc05a4e238980400fbdc6dbfb'],
    ['colombiana', 'vmc', '36aa57efa60844bbaacb3e71ce322640'],
    ['susy_diaz', 'vsd', 'bbd4e6b4f3af48bd9297c0f9cb0559ae'],
    ['bebe', 'vbebe', '3c6210107c2b4c2c82c7b236253a96e5'],
    ['melcochita', 'vmel', 'f5a97f9b5a3f4a2f8b8c1f6fefe410ad'],
    ['wendy_guevara', 'vwg', '5a48b199c5af4b6c87d34a536c4813f0'],
  ]) {
    const selected = getVoiceByCommand(command);
    assert.equal(selected, getChatVoice(key));
    assert.equal(selected.provider, 'fish');
    assert.equal(selected.voiceId, voiceId);
  }
});

test('el servicio usa otro adaptador y otro ID sin conocer su API', async () => {
  const { synthesizeVoice } = service(async (url, init) => {
    assert.equal(url, 'https://another.example/tts');
    assert.equal(init.headers['x-api-key'], 'private-key');
    assert.deepEqual(JSON.parse(init.body), { text: 'Hola', speaker: 'opaque-id' });
    assert.equal(init.redirect, 'error');
    return new Response('clip', { headers: { 'content-type': 'audio/mpeg' } });
  });
  const clip = await synthesizeVoice(
    'Hola',
    voice,
    new AbortController().signal,
    trace(),
  );
  assert.equal(clip.headers.get('content-type'), 'audio/mpeg');
  assert.equal(await clip.text(), 'clip');
});

test('sin proveedor o credencial no se hacen peticiones externas', async () => {
  for (const selected of [voice, { ...voice, provider: 'missing' }]) {
    const { synthesizeVoice } = service(assert.fail, undefined, {});
    await assert.rejects(
      synthesizeVoice('Hola', selected, new AbortController().signal, trace()),
      (e) => e.code === 'not-configured',
    );
  }
});

test('rechaza fallos HTTP, formatos distintos, clips vacíos, excesivos y cuerpos interrumpidos', async () => {
  const replies = [
    () => new Response('private detail', { status: 429 }),
    () => new Response('wav', { headers: { 'content-type': 'audio/wav' } }),
    () => new Response('', { headers: { 'content-type': 'audio/mpeg' } }),
    () =>
      new Response(new Uint8Array(1024 * 1024 + 1), {
        headers: { 'content-type': 'audio/mpeg' },
      }),
    () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.error(new Error('broken body'));
          },
        }),
        { headers: { 'content-type': 'audio/mpeg' } },
      ),
  ];
  for (const reply of replies) {
    const { synthesizeVoice } = service(async () => reply());
    await assert.rejects(
      synthesizeVoice('Hola', voice, new AbortController().signal, trace()),
      (e) => e.code === 'failed',
    );
  }
});

test('cancelar durante la lectura del cuerpo libera el stream y no devuelve audio parcial', async () => {
  const controller = new AbortController();
  let cancelled = false;
  const { synthesizeVoice } = service(
    async () =>
      new Response(
        new ReadableStream({
          start(stream) {
            stream.enqueue(new Uint8Array([1]));
            setImmediate(() => controller.abort());
          },
          cancel() {
            cancelled = true;
          },
        }),
        { headers: { 'content-type': 'audio/mpeg' } },
      ),
  );
  await assert.rejects(
    synthesizeVoice('Hola', voice, controller.signal, trace()),
    (e) => e.code === 'failed',
  );
  assert.equal(cancelled, true);
});
