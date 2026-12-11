const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');
const { createHmac, randomUUID } = require('node:crypto');
const { voiceTraceHeader, voiceClipHeader } = require('../public/shared/chat-voices.mjs');

function signTicket(
  secret,
  session,
  traceId,
  issued = Date.now(),
  comment = '!vpj Hola Ari',
) {
  const payload = Buffer.from(
    JSON.stringify([issued, traceId, comment, randomUUID()]),
  ).toString('base64url');
  const signature = createHmac('sha256', secret)
    .update(`voice-live:\n${session}\n${payload}`)
    .digest('hex');
  return `${payload}.${signature}`;
}

const { load } = createModuleLoader({
  SpeechSynthesisUtterance: class {
    constructor(text) {
      this.text = text;
    }
  },
});
const { getSpokenText } = load('../src/features/chat-voice/comments.ts');
const { createVoicePlayer } = load('../src/features/chat-voice/player.ts');

test('Sonidos solo sintetiza un comando de voz firmado, reciente y de su propia sesión', () => {
  const secret = 'a'.repeat(64);
  const { load: loadTicket } = createModuleLoader({
    Buffer,
    process: { env: { LIVE_CONTROL_SECRET: secret } },
  });
  const { redeemLiveVoiceTicket } = loadTicket(
    '../src/features/chat-voice/live-source-ticket.ts',
  );
  const traceId = randomUUID();
  const ticket = signTicket(secret, 'session-a', traceId);
  assert.equal(redeemLiveVoiceTicket('session-b', ticket), null);
  assert.equal(redeemLiveVoiceTicket('session-a', ticket).text, 'Hola Ari');
  assert.match(
    redeemLiveVoiceTicket('session-a', signTicket(secret, 'session-a', randomUUID()))
      .attemptId,
    /^[a-f0-9-]{36}$/,
  );
  assert.equal(redeemLiveVoiceTicket('session-a', ticket).reason, 'replayed');
  const homero = signTicket(secret, 'session-c', traceId, Date.now(), '!VHS Hola Ari');
  assert.equal(redeemLiveVoiceTicket('session-c', homero).voiceKey, 'homero_simpson');
  const unknownCommand = signTicket(
    secret,
    'session-d',
    traceId,
    Date.now(),
    '!unknown Hola Ari',
  );
  assert.equal(redeemLiveVoiceTicket('session-d', unknownCommand).reason, 'invalid-text');
  const expired = signTicket(secret, 'session-a', traceId, Date.now() - 30_000);
  assert.equal(redeemLiveVoiceTicket('session-a', expired).reason, 'expired');
});

test('la prueba en Sonidos se entrega una vez y solo a la sesión de origen', () => {
  const { load: loadPreview } = createModuleLoader({}, { 'server-only': {} });
  const { storeSourcePreview, takeSourcePreview } = loadPreview(
    '../src/features/chat-voice/source-preview.ts',
  );
  const audio = new Blob(['clip'], { type: 'audio/mpeg' });
  const traceId = randomUUID();
  const id = storeSourcePreview('session-a', audio, traceId);
  assert.equal(takeSourcePreview('session-b', id), null);
  const preview = takeSourcePreview('session-a', id);
  assert.equal(preview.audio, audio);
  assert.equal(preview.traceId, traceId);
  assert.equal(takeSourcePreview('session-a', id), null);
});

test('el adaptador Fish solicita el modelo gratuito y solo el texto de la frase', async () => {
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
        getLiveAccess: async () => ({
          status: 'active',
          account: { userId: 'owner', sessionId: 'session-owner' },
        }),
      },
    },
  );
  const { POST } = loadRoute('../src/app/api/chat-voice/synthesize/route.ts');
  const endpoint = origin + '/api/chat-voice/synthesize';
  const oldRequest = new Request(endpoint + '?text=hola+ari', {
    method: 'POST',
    headers: { origin },
  });
  assert.equal((await POST(oldRequest)).status, 400);
  assert.equal(calls, 0);
  for (const body of [{ text: 'hola ari' }, { text: 'hola ari', voice: 'unknown' }]) {
    const response = await POST(
      new Request(endpoint, {
        method: 'POST',
        headers: { origin, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );
    assert.equal(response.status, 400);
  }
  assert.equal(calls, 0);
  const request = () =>
    new Request(endpoint, {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'hola ari', voice: 'paisana_jacinta' }),
    });
  const response = await POST(request());
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'test');
  const queuedResponse = await POST(request());
  assert.equal(queuedResponse.status, 200);
  assert.equal(await queuedResponse.text(), 'test');
  assert.equal(calls, 2);
});

test('las voces correlacionan el canje LIVE y el envío manual a Sonidos con Fish simulado', async (t) => {
  const origin = 'https://live.example.test';
  const secret = 'a'.repeat(64);
  const linkId = randomUUID();
  const runtime = randomUUID();
  const key = 'b'.repeat(64);
  const emotePath = `${randomUUID()}/${randomUUID()}.mp3`;
  const emoteUrl = origin + '/signed-emote';
  const traces = [];
  let owner = 'owner';
  let fishStatus = 200;
  let sent;
  let capabilityCalls = 0;
  let manifestCalls = 0;
  t.mock.method(console, 'info', (line) => traces.push(JSON.parse(line)));
  const sourceModule = {
    signSourceClip: async (id, suppliedKey, path) => {
      assert.equal(id, linkId);
      assert.equal(suppliedKey, key);
      assert.equal(path, emotePath);
      return emoteUrl;
    },
    resolveAudioSource: async (id, suppliedKey) => {
      manifestCalls++;
      assert.equal(id, linkId);
      assert.equal(suppliedKey, key);
      return { session: runtime, rules: [] };
    },
    resolveAudioCapability: async (id, suppliedKey) => {
      capabilityCalls++;
      assert.equal(id, linkId);
      assert.equal(suppliedKey, key);
      return { session: runtime };
    },
  };
  const { load: loadRoutes } = createModuleLoader(
    {
      Buffer,
      Response,
      process: {
        env: { FISH_AUDIO_API_KEY: 'fixture-fish-key', LIVE_CONTROL_SECRET: secret },
      },
      fetch: async (_, { body }) => {
        assert.match(JSON.parse(body).text, /^hola ari$/i);
        if (fishStatus !== 200)
          return new Response('fixture-provider-details', { status: fishStatus });
        return new Response('mp3', { headers: { 'Content-Type': 'audio/mpeg' } });
      },
    },
    {
      'server-only': {},
      '../../../../features/live/backend-control': {
        controlBackend: async (_, _account, _user, _signal, payload) => {
          sent = payload;
          return { id: runtime };
        },
      },
      '../../../../features/auth/config': { getAppOrigin: () => origin },
      '../../../../features/live/lifecycle': {
        getLiveAccess: async () => ({
          status: 'active',
          account: { userId: owner, sessionId: runtime },
        }),
      },
      '../../../../../features/emote-sounds/source': sourceModule,
      '../../../../../../features/emote-sounds/source': sourceModule,
    },
  );
  const { POST } = loadRoutes('../src/app/api/chat-voice/synthesize/route.ts');
  const { GET: getSource } = loadRoutes(
    '../src/app/api/overlay-source/[id]/sounds/route.ts',
  );
  const { GET: getVoice } = loadRoutes(
    '../src/app/api/overlay-source/[id]/sounds/voice/route.ts',
  );
  const requestSound = (query = '', headers = {}) =>
    (headers[voiceClipHeader] ? getVoice : getSource)(
      new Request(`${origin}/api/overlay-source/${linkId}/sounds${query}`, {
        headers: { Authorization: `Bearer ${key}`, ...headers },
      }),
      { params: Promise.resolve({ id: linkId }) },
    );
  const redeem = (clip) => requestSound('', { [voiceClipHeader]: clip });
  const clipQuery = (clip) => '?' + new URLSearchParams({ clip });
  const stages = (id) =>
    traces
      .filter(({ traceId }) => traceId === id)
      .map(({ flow, stage, outcome }) => [flow, stage, outcome]);

  const liveId = randomUUID();
  const ticket = signTicket(secret, runtime, liveId);
  assert.equal((await requestSound(clipQuery('voice-live:' + ticket))).status, 404);
  assert.equal(
    (
      await getSource(
        new Request(`${origin}/api/overlay-source/${linkId}/sounds`, {
          headers: {
            Authorization: `Bearer ${key}`,
            [voiceClipHeader]: 'voice-live:' + ticket,
          },
        }),
        { params: Promise.resolve({ id: linkId }) },
      )
    ).status,
    404,
  );
  assert.equal(manifestCalls, 0);
  assert.equal(await (await redeem('voice-live:' + ticket)).text(), 'mp3');
  assert.equal((await redeem('voice-live:' + ticket)).status, 404);
  assert.deepEqual(stages(liveId), [
    ['live', 'redemption', 'accepted'],
    ['live', 'synthesis', 'requested'],
    ['live', 'synthesis', 'audio-response'],
    ['live', 'redemption', 'replayed'],
  ]);
  const expiredId = randomUUID();
  const expired = signTicket(secret, runtime, expiredId, Date.now() - 30_000);
  assert.equal((await redeem('voice-live:' + expired)).status, 404);
  assert.deepEqual(stages(expiredId), [['live', 'redemption', 'expired']]);

  const manual = await POST(
    new Request(origin + '/api/chat-voice/synthesize', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hola Ari', voice: 'paisana_jacinta', source: true }),
    }),
  );
  assert.equal(manual.status, 204);
  const manualId = manual.headers.get(voiceTraceHeader);
  assert.equal(sent.traceId, manualId);
  assert.notEqual(manualId, sent.clipId);
  assert.equal(
    (await requestSound(clipQuery('voice-preview:' + sent.clipId))).status,
    404,
  );
  assert.equal(await (await redeem('voice-preview:' + sent.clipId)).text(), 'mp3');
  assert.equal(capabilityCalls, 4);
  assert.equal(manifestCalls, 0);
  const emote = await requestSound(clipQuery(emotePath));
  assert.equal(emote.status, 200);
  assert.deepEqual(await emote.json(), { url: emoteUrl });
  assert.deepEqual(stages(manualId), [
    ['manual-source', 'request', 'accepted'],
    ['manual-source', 'synthesis', 'requested'],
    ['manual-source', 'synthesis', 'audio-response'],
    ['manual-source', 'delivery', 'forwarded'],
    ['manual-source', 'clip', 'retrieved'],
  ]);
  owner = 'other-owner';
  fishStatus = 429;
  const failed = await POST(
    new Request(origin + '/api/chat-voice/synthesize', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hola Ari', voice: 'paisana_jacinta' }),
    }),
  );
  assert.equal(failed.status, 502);
  assert.deepEqual(stages(failed.headers.get(voiceTraceHeader)), [
    ['panel', 'request', 'accepted'],
    ['panel', 'synthesis', 'requested'],
    ['panel', 'synthesis', 'provider-http-429'],
    ['panel', 'response', 'failed'],
  ]);
  for (const sensitive of [
    'Hola Ari',
    key,
    linkId,
    ticket,
    sent.clipId,
    'fixture-fish-key',
    'fixture-provider-details',
  ]) {
    assert.equal(JSON.stringify(traces).includes(sensitive), false);
  }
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

test('Chat por voz: conserva una cola local amplia sin filtros por usuario', (t) => {
  const spoken = [];
  const read = [];
  let cancels = 0;
  let previews = 0;
  const player = createVoicePlayer({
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
  for (let i = 0; i < 7; i++) spoken[i].onend();
  assert.deepEqual(
    spoken.map((utterance) => utterance.text),
    [
      'Hola',
      'Otro de Ari',
      'HOLA',
      'Mensaje 1',
      'Mensaje 2',
      'Mensaje 3',
      'Mensaje 4',
      'Mensaje 5',
    ],
  );
  assert.deepEqual(read, ['ari', 'ari', 'fan', 'fan1', 'fan2', 'fan3', 'fan4', 'fan5']);
  enqueue('ari', 'Hola');
  enqueue('fan', 'Mensaje atrasado');
  spoken[7].onend();
  spoken[8].onend();
  assert.deepEqual(
    spoken.slice(8).map((utterance) => utterance.text),
    ['Hola', 'Mensaje atrasado'],
  );
  player.clear();
  assert.equal(cancels, 1);
  spoken[9].onend();
  assert.equal(spoken.length, 10);

  player.preview({ volume: 1, rate: 1 });
  player.clear();
  spoken[10].onend();
  assert.equal(previews, 0);
  player.preview({ volume: 1, rate: 1 });
  spoken[11].onend();
  assert.equal(previews, 1);
});

test('Chat por voz: la API entrega solo la clave de chat al propietario autenticado', async () => {
  const id = 'c5d5291a-ab68-4c54-8f6d-171ed8de0406';
  const origin = 'https://live.example.test';
  const account = { userId: 'owner', sessionId: id };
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
      '../../../../features/chat-voice/synthesis-queue': {
        cancelVoiceSynthesis() {},
        resumeVoiceSynthesis() {},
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
