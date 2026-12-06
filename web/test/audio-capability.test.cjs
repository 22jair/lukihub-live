const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { createModuleLoader } = require('./load-typescript.cjs');

test('la fuente de voz resuelve una capacidad mínima con una sola RPC y sin reglas', async () => {
  const session = randomUUID();
  const sourceId = randomUUID();
  const sourceKey = 'b'.repeat(64);
  const binding = 'c'.repeat(64);
  const rules = Array.from({ length: 100 }, (_, index) => ({
    creatorId: String(index + 1),
    emoteId: String(index + 101),
    path: `${randomUUID()}/${randomUUID()}.mp3`,
    enabled: true,
    volume: 65,
    cooldown: 3,
    audience: 'moderators_and_subscribers',
    minimumFanLevel: null,
  }));
  const calls = [];
  const client = {
    async rpc(name, args) {
      calls.push([name, args]);
      const base = { session, binding };
      return {
        data: name === 'emote_audio_source' ? { ...base, rules } : base,
        error: null,
      };
    },
  };
  const { load } = createModuleLoader(
    { process: { env: { LIVE_CONTROL_SECRET: 'a'.repeat(64) } } },
    {
      'server-only': {},
      '@supabase/supabase-js': { createClient: () => client },
      '../auth/config': {
        getAuthConfig: () => ({
          url: 'https://supabase.fixture',
          publishableKey: 'fixture-key',
        }),
      },
    },
  );
  const { resolveAudioCapability, resolveAudioSource } = load(
    '../src/features/emote-sounds/source.ts',
  );

  const capability = await resolveAudioCapability(sourceId, sourceKey);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'emote_audio_capability');
  assert.equal(calls[0][1].p_id, sourceId);
  assert.equal(calls[0][1].p_key, sourceKey);
  assert.deepEqual(Object.keys(capability).sort(), ['session', 'token']);

  const manifest = await resolveAudioSource(sourceId, sourceKey);
  assert.equal(calls.length, 2);
  assert.equal(calls[1][0], 'emote_audio_source');
  assert.ok(JSON.stringify(manifest).length > JSON.stringify(capability).length * 100);
});
