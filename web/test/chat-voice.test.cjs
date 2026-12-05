const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');
const { createHmac } = require('node:crypto');

const { load } = createModuleLoader({
  SpeechSynthesisUtterance: class {
    constructor(text) {
      this.text = text;
    }
  },
});
const { getSpokenText } = load('../src/features/chat-voice/comments.ts');
const { createVoicePlayer } = load('../src/features/chat-voice/player.ts');

test('Sonidos solo sintetiza un !pj firmado, reciente y de su propia sesión', () => {
  const secret = 'a'.repeat(64);
  const { load: loadTicket } = createModuleLoader({
    Buffer,
    process: { env: { LIVE_CONTROL_SECRET: secret } },
  });
  const { redeemLivePjTicket } = loadTicket(
    '../src/features/chat-voice/live-source-ticket.ts',
  );
  const payload = Buffer.from(
    JSON.stringify([Date.now(), 'nonce', '!pj Hola Ari']),
  ).toString('base64url');
  const signature = createHmac('sha256', secret)
    .update(`pj-live:\nsession-a\n${payload}`)
    .digest('hex');
  const ticket = `${payload}.${signature}`;
  assert.equal(redeemLivePjTicket('session-b', ticket), null);
  assert.equal(redeemLivePjTicket('session-a', ticket), 'Hola Ari');
  assert.equal(redeemLivePjTicket('session-a', ticket), null);
});

test('la prueba en Sonidos se entrega una vez y solo a la sesión de origen', () => {
  const { load: loadPreview } = createModuleLoader({}, { 'server-only': {} });
  const { storeSourcePreview, takeSourcePreview } = loadPreview(
    '../src/features/chat-voice/source-preview.ts',
  );
  const audio = new Blob(['clip'], { type: 'audio/mpeg' });
  const id = storeSourcePreview('session-a', audio);
  assert.equal(takeSourcePreview('session-b', id), null);
  assert.equal(takeSourcePreview('session-a', id), audio);
  assert.equal(takeSourcePreview('session-a', id), null);
});

test('!pj solicita el modelo gratuito y solo el texto de la frase', async () => {
  const origin = 'http://localhost:3000';
  let calls = 0;
  const { load: loadRoute } = createModuleLoader(
    {
      Response,
      process: { env: { FISH_AUDIO_API_KEY: 'test-key' } },
      fetch: async (url, options) => {
        calls++;
        assert.equal(url, 'https://api.fish.audio/v1/tts');
        assert.equal(options.headers.model, 's3-pro-free');
        assert.deepEqual(JSON.parse(options.body), {
          text: 'hola ari',
          reference_id: '61e907797ce848be99652566fe145125',
          format: 'mp3',
        });
        return new Response('test', { headers: { 'Content-Type': 'audio/mpeg' } });
      },
    },
    {
      'server-only': {},
      '../../../../features/live/backend-control': {},
      '../../../../features/auth/config': { getAppOrigin: () => origin },
      '../../../../features/live/lifecycle': {
        getLiveAccess: async () => ({ status: 'active', account: { userId: 'owner' } }),
      },
    },
  );
  const { POST } = loadRoute('../src/app/api/chat-voice/pj/route.ts');
  const request = new Request(origin + '/api/chat-voice/pj?text=hola+ari', {
    method: 'POST',
    headers: { origin },
  });
  const response = await POST(request);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'test');
  assert.equal((await POST(request)).status, 429);
  assert.equal(calls, 1);
});

test('Chat por voz: el comando es explícito y los enlaces no se leen', () => {
  assert.equal(getSpokenText('Hola Ari', 'command'), '');
  assert.equal(getSpokenText(' !VOZ  Qué tal  Ari ', 'command'), 'Qué tal Ari');
  assert.equal(getSpokenText('!vozalgo hola', 'command'), '');
  assert.equal(getSpokenText('!nieve', 'all'), '');
  assert.equal(getSpokenText('!voz mira https://example.com', 'command'), '');
  assert.equal(getSpokenText('🎄🎄', 'all'), '');
  assert.equal(getSpokenText('¡Hola!', 'all'), '¡Hola!');
  assert.equal(Array.from(getSpokenText('ñ'.repeat(151), 'all')).length, 140);
});

test('Chat por voz: limita la cola, el ritmo por usuario y los mensajes repetidos', (t) => {
  const spoken = [];
  const read = [];
  let time = 1000;
  let cancels = 0;
  let previews = 0;
  const player = createVoicePlayer({
    now: () => time,
    synthesis: {
      speak(utterance) {
        spoken.push(utterance);
        utterance.onstart();
      },
      cancel() {
        cancels++;
        spoken.at(-1).onerror({ error: 'canceled' });
      },
    },
    onRead: ({ username }) => read.push(username),
    onPreviewEnd: () => previews++,
    onError: assert.fail,
  });
  t.after(() => player.clear());
  const enqueue = (username, text) =>
    player.enqueue({ type: 'chat-comment', username, text }, 'all', {
      volume: 0.5,
      rate: 1,
    });

  enqueue('ari', 'Hola');
  enqueue('ari', 'Otro de Ari');
  enqueue('fan', ' HOLA ');
  for (let i = 1; i <= 5; i++) enqueue('fan' + i, 'Mensaje ' + i);
  assert.deepEqual(
    spoken.map((utterance) => utterance.text),
    ['Hola'],
  );
  assert.equal(spoken[0].volume, 0.5);
  assert.equal(spoken[0].lang, 'es-PE');
  for (let i = 0; i < 5; i++) spoken[i].onend();
  assert.deepEqual(
    spoken.map((utterance) => utterance.text),
    ['Hola', 'Mensaje 1', 'Mensaje 2', 'Mensaje 3', 'Mensaje 4'],
  );

  time += 13_000;
  enqueue('ari', 'Hola');
  enqueue('fan', 'Mensaje atrasado');
  time += 11_000;
  spoken[5].onend();
  assert.equal(spoken.length, 6);
  enqueue('ari', 'Otro de Ari');
  assert.deepEqual(read, ['ari', 'fan1', 'fan2', 'fan3', 'fan4', 'ari', 'ari']);
  player.clear();
  assert.equal(cancels, 1);
  spoken[6].onend();
  assert.equal(spoken.length, 7);

  player.preview({ volume: 1, rate: 1 });
  player.clear();
  spoken[7].onend();
  assert.equal(previews, 0);
  player.preview({ volume: 1, rate: 1 });
  spoken[8].onend();
  assert.equal(previews, 1);
});

test('Chat por voz: la API entrega solo la clave de chat al propietario autenticado', async () => {
  const id = 'c5d5291a-ab68-4c54-8f6d-171ed8de0406';
  const origin = 'https://live.example.test';
  const account = { userId: 'owner' };
  const chatToken = 'a'.repeat(64);
  const savedRule = { audience: 'fan_club', minimumFanLevel: 20, revision: 3 };
  let status = 'unauthenticated';
  const calls = [];
  const { load: loadRoute } = createModuleLoader(
    { Response },
    {
      '../../../../features/auth/config': { getAppOrigin: () => origin },
      '../../../../features/live/lifecycle': {
        getLiveAccess: async () => ({ status, account }),
      },
      '../../../../features/chat-voice/settings-repository': {
        getChatVoiceSettings: async (userId) => {
          assert.equal(userId, account.userId);
          return savedRule;
        },
      },
      '../../../../features/live/backend-control': {
        LiveControlError: class extends Error {},
        async controlBackend(command, owner, _username, _signal, rule) {
          calls.push([command, owner, rule]);
          return { id, chatToken, controlToken: 'must not be exposed' };
        },
      },
    },
  );
  const { POST } = loadRoute('../src/app/api/chat-voice/session/route.ts');
  const request = (from) =>
    new Request(origin + '/api/chat-voice/session', {
      method: 'POST',
      headers: { origin: from },
    });

  assert.equal((await POST(request('https://other.test'))).status, 403);
  assert.equal((await POST(request(origin))).status, 401);
  assert.equal(calls.length, 0);
  status = 'active';
  const response = await POST(request(origin));
  assert.deepEqual(calls, [['chat-session', account, savedRule]]);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await response.json(), { id, chatToken });
});
