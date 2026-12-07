const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');

test('el estado compartido de Audio exige sesión y devuelve solo la disponibilidad de la fuente', async () => {
  let active = false;
  let calls = 0;
  const { load } = createModuleLoader(
    { Response, Request },
    {
      '../../../../features/live/lifecycle': {
        getLiveAccess: async () =>
          active
            ? { status: 'active', account: { userId: 'owner' } }
            : { status: 'missing' },
      },
      '../../../../features/live/backend-control': {
        controlBackend: async (action) => {
          calls++;
          assert.equal(action, 'emote-catalog');
          return { audioReady: true, observed: ['not-exposed'] };
        },
      },
    },
  );
  const { GET } = load('../src/app/api/audio-source/status/route.ts');
  const request = () => new Request('https://live.example.test/api/audio-source/status');
  assert.equal((await GET(request())).status, 401);
  assert.equal(calls, 0);
  active = true;
  const response = await GET(request());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { audioReady: true });
});
