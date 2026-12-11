const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac, randomUUID } = require('node:crypto');
const { createModuleLoader } = require('./load-typescript.cjs');
const { defaultChatVoice, voiceClipHeader } = require('../public/shared/chat-voices.mjs');

for (const contentType of ['audio/mpeg', 'audio/wav']) {
  test(`conserva ${contentType} y sus bytes en panel, LIVE y prueba en Sonidos`, async () => {
    const origin = 'https://live.example.test';
    const secret = 'a'.repeat(64);
    const sourceKey = 'b'.repeat(64);
    const linkId = randomUUID();
    const session = randomUUID();
    const bytes = new Uint8Array([0, 1, 128, 255]);
    let owner = 'panel';
    let sent;
    let providerCalls = 0;
    const { load } = createModuleLoader(
      {
        Response,
        Buffer,
        process: { env: { TEST_VOICE_KEY: 'fixture-key', LIVE_CONTROL_SECRET: secret } },
        fetch: async () => {
          providerCalls++;
          return new Response(bytes, { headers: { 'Content-Type': contentType } });
        },
      },
      {
        'server-only': {},
        './providers/registry': {
          getVoiceProvider: () => ({
            apiKeyEnv: 'TEST_VOICE_KEY',
            contentType,
            buildRequest: () => ({ url: 'https://voice.example.test/tts', init: {} }),
          }),
        },
        '../../../../features/auth/config': { getAppOrigin: () => origin },
        '../../../../features/live/lifecycle': {
          getLiveAccess: async () => ({
            status: 'active',
            account: { userId: owner, sessionId: session },
          }),
        },
        '../../../../features/live/backend-control': {
          controlBackend: async (_, _account, _username, _signal, payload) => {
            if (payload) sent = payload;
            return { id: session };
          },
        },
        '../../../../../../features/emote-sounds/source': {
          resolveAudioCapability: async () => ({ session }),
        },
      },
    );
    const { POST } = load('../src/app/api/chat-voice/synthesize/route.ts');
    const { GET } = load('../src/app/api/overlay-source/[id]/sounds/voice/route.ts');
    const post = (source = false) =>
      POST(
        new Request(origin + '/api/chat-voice/synthesize', {
          method: 'POST',
          headers: { origin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: 'Hola', voice: defaultChatVoice.key, source }),
        }),
      );
    const getClip = (clip) =>
      GET(
        new Request(`${origin}/api/overlay-source/${linkId}/sounds/voice`, {
          headers: { Authorization: `Bearer ${sourceKey}`, [voiceClipHeader]: clip },
        }),
        { params: Promise.resolve({ id: linkId }) },
      );
    const assertAudio = async (response) => {
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Content-Type'), contentType);
      assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
      assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
    };

    await assertAudio(await post());

    const payload = Buffer.from(
      JSON.stringify([
        Date.now(),
        randomUUID(),
        `!${defaultChatVoice.command} Hola`,
        randomUUID(),
      ]),
    ).toString('base64url');
    const signature = createHmac('sha256', secret)
      .update(`voice-live:\n${session}\n${payload}`)
      .digest('hex');
    await assertAudio(await getClip(`voice-live:${payload}.${signature}`));

    owner = 'manual-source';
    assert.equal((await post(true)).status, 204);
    await assertAudio(await getClip('voice-preview:' + sent.clipId));
    assert.equal(providerCalls, 3);
  });
}
