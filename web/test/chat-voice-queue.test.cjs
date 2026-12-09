const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');
const { createHmac, randomUUID } = require('node:crypto');

const voice = { key: 'test', provider: 'fish', voiceId: 'voice' };

function loadQueue(synthesizeVoice) {
  return createModuleLoader({}, { './synthesis': { synthesizeVoice } }).load(
    '../src/features/chat-voice/synthesis-queue.ts',
  );
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}

test('Chat por voz: procesa cada live en orden FIFO', async () => {
  const first = deferred();
  const calls = [];
  const queue = loadQueue(async (text) => {
    calls.push(text);
    if (text === 'uno') await first.promise;
    return new Response(text);
  });
  const a = queue.enqueueVoiceSynthesis(
    'live-a',
    'uno',
    voice,
    new AbortController().signal,
    {
      flow: 'live',
      traceId: 'a'.repeat(36),
    },
  );
  const b = queue.enqueueVoiceSynthesis(
    'live-a',
    'dos',
    voice,
    new AbortController().signal,
    {
      flow: 'live',
      traceId: 'b'.repeat(36),
    },
  );
  await Promise.resolve();
  assert.deepEqual(calls, ['uno']);
  first.resolve();
  assert.equal(await (await a).text(), 'uno');
  assert.equal(await (await b).text(), 'dos');
  assert.deepEqual(calls, ['uno', 'dos']);
});

test('Chat por voz: mantiene colas aisladas entre lives', async () => {
  const calls = [];
  const queue = loadQueue(async (text) => {
    calls.push(text);
    return new Response(text);
  });
  const a = queue.enqueueVoiceSynthesis(
    'live-a',
    'a',
    voice,
    new AbortController().signal,
    {
      flow: 'live',
      traceId: 'a'.repeat(36),
    },
  );
  const b = queue.enqueueVoiceSynthesis(
    'live-b',
    'b',
    voice,
    new AbortController().signal,
    {
      flow: 'live',
      traceId: 'b'.repeat(36),
    },
  );
  await Promise.all([a, b]);
  assert.deepEqual(calls.sort(), ['a', 'b']);
});

test('Chat por voz: rechaza solo el mensaje 51 de un live', async () => {
  const gate = deferred();
  const queue = loadQueue(async () => gate.promise.then(() => new Response('ok')));
  const requests = [];
  for (let index = 0; index < 51; index++) {
    requests.push(
      queue.enqueueVoiceSynthesis(
        'live-a',
        String(index),
        voice,
        new AbortController().signal,
        {
          flow: 'live',
          traceId: String(index).padStart(36, '0'),
        },
      ),
    );
  }
  assert.throws(
    () =>
      queue.enqueueVoiceSynthesis('live-a', '51', voice, new AbortController().signal, {
        flow: 'live',
        traceId: '5'.repeat(36),
      }),
    /queue is full/,
  );
  gate.resolve();
  await Promise.all(requests.slice(0, 51));
});

test('Chat por voz: cancela pendientes al cerrar un live', async () => {
  const gate = deferred();
  const queue = loadQueue(async (_text, _voice, signal) =>
    Promise.race([
      gate.promise.then(() => new Response('ok')),
      new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(new Error('aborted'))),
      ),
    ]),
  );
  const active = queue.enqueueVoiceSynthesis(
    'live-a',
    'activo',
    voice,
    new AbortController().signal,
    {
      flow: 'live',
      traceId: 'a'.repeat(36),
    },
  );
  const pending = queue.enqueueVoiceSynthesis(
    'live-a',
    'pendiente',
    voice,
    new AbortController().signal,
    {
      flow: 'live',
      traceId: 'b'.repeat(36),
    },
  );
  queue.cancelVoiceSynthesis('live-a');
  await assert.rejects(pending, /Live ended/);
  assert.throws(
    () =>
      queue.enqueueVoiceSynthesis(
        'live-a',
        'nuevo',
        voice,
        new AbortController().signal,
        {
          flow: 'live',
          traceId: 'c'.repeat(36),
        },
      ),
    /Live ended/,
  );
  gate.resolve();
  await assert.rejects(active);
});

test('Chat por voz: aborta la síntesis activa al cerrar un live', async () => {
  let receivedSignal;
  const queue = loadQueue((_text, _voice, signal) => {
    receivedSignal = signal;
    return new Promise((_, reject) =>
      signal.addEventListener('abort', () => reject(new Error('aborted'))),
    );
  });
  const active = queue.enqueueVoiceSynthesis(
    'live-a',
    'activo',
    voice,
    new AbortController().signal,
    {
      flow: 'live',
      traceId: 'a'.repeat(36),
    },
  );
  await Promise.resolve();
  queue.cancelVoiceSynthesis('live-a');
  assert.equal(receivedSignal.aborted, true);
  await assert.rejects(active, /aborted/);
});

test('Chat por voz: permite sintetizar al reconectar el mismo login', async () => {
  const queue = loadQueue(async (text) => new Response(text));
  queue.cancelVoiceSynthesis('live-a');
  assert.throws(
    () =>
      queue.enqueueVoiceSynthesis(
        'live-a',
        'bloqueado',
        voice,
        new AbortController().signal,
        {
          flow: 'live',
          traceId: 'a'.repeat(36),
        },
      ),
    /Live ended/,
  );
  queue.resumeVoiceSynthesis('live-a');
  const response = await queue.enqueueVoiceSynthesis(
    'live-a',
    'nuevo live',
    voice,
    new AbortController().signal,
    { flow: 'live', traceId: 'b'.repeat(36) },
  );
  assert.equal(await response.text(), 'nuevo live');
});

test('Un cierre tardío del LIVE anterior no cancela la cola del nuevo intento', async () => {
  const queue = loadQueue(async (text) => new Response(text));
  const sessionId = randomUUID();
  const previousAttempt = randomUUID();
  const currentAttempt = randomUUID();
  const secret = 'a'.repeat(64);
  const queueApi = {
    cancelVoiceSynthesis: queue.cancelVoiceSynthesis,
    resumeVoiceSynthesis: queue.resumeVoiceSynthesis,
    liveVoiceQueueKey: queue.liveVoiceQueueKey,
  };
  const { load } = createModuleLoader(
    { Response, Buffer, process: { env: { LIVE_CONTROL_SECRET: secret } } },
    {
      '../../../../features/chat-voice/synthesis-queue': queueApi,
      '../../../../features/live/links': {
        isLinkId: (value) => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value),
      },
      '../../../../features/auth/config': { getAppOrigin: () => 'https://live.test' },
      '../../../../features/live/lifecycle': {
        getLiveAccess: async () => ({ status: 'active', account: { sessionId } }),
      },
      '../../../../features/chat-voice/settings-repository': {},
      '../../../../features/live/backend-control': {},
    },
  );
  const { PATCH } = load('../src/app/api/chat-voice/session/route.ts');
  const { POST } = load('../src/app/api/internal/live-ended/route.ts');
  const timestamp = String(Date.now());
  const body = JSON.stringify({ sessionId, attemptId: previousAttempt });
  const signature = createHmac('sha256', secret)
    .update(timestamp + '\nPOST /api/internal/live-ended\n' + body)
    .digest('hex');
  const reopened = await PATCH(
    new Request('https://live.test/api/chat-voice/session', {
      method: 'PATCH',
      headers: { origin: 'https://live.test' },
    }),
  );
  assert.equal(reopened.status, 204);
  const closed = await POST(
    new Request('https://live.test/api/internal/live-ended', {
      method: 'POST',
      headers: { 'x-live-timestamp': timestamp, 'x-live-signature': signature },
      body,
    }),
  );
  assert.equal(closed.status, 204);
  assert.throws(
    () =>
      queue.enqueueVoiceSynthesis(
        queue.liveVoiceQueueKey(sessionId, previousAttempt),
        'anterior',
        voice,
        new AbortController().signal,
        { flow: 'live', traceId: randomUUID() },
      ),
    /Live ended/,
  );
  const response = await queue.enqueueVoiceSynthesis(
    queue.liveVoiceQueueKey(sessionId, currentAttempt),
    'nuevo',
    voice,
    new AbortController().signal,
    { flow: 'live', traceId: randomUUID() },
  );
  assert.equal(await response.text(), 'nuevo');
});
