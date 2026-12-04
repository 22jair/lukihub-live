const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { createModuleLoader } = require('./load-typescript.cjs');

const modulePath = '../src/features/live/browser-session.ts';
const signal = () => new AbortController().signal;
const credentials = () => ({
  id: randomUUID(),
  controlToken: randomBytes(32).toString('hex'),
  viewToken: randomBytes(32).toString('hex'),
});

function browser() {
  const requests = [];
  const session = credentials();
  const { load, context } = createModuleLoader({
    window: {
      sessionStorage: {
        getItem() {
          throw new Error('No debe leerse');
        },
        setItem() {
          throw new Error('No debe escribirse');
        },
      },
    },
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => session };
    },
  });
  return { ...load(modulePath), context, requests, load, session };
}

test('La sesion se recupera de la cuenta, sin reutilizar credenciales de sessionStorage', async () => {
  const instance = browser();
  assert.equal((await instance.getAccountSession(signal())).id, instance.session.id);
  assert.equal((await instance.getAccountSession(signal())).id, instance.session.id);
  assert.equal(instance.requests.length, 2);
  assert.equal(instance.requests[0].url, '/api/live/session');
  assert.equal(instance.requests[0].options.credentials, 'same-origin');
  assert.equal(instance.requests[0].options.body, '{}');
  assert.equal(instance.requests[0].options.headers.authorization, undefined);
});

test('El enlace estable no contiene credenciales temporales ni cambia al renovar la sesion', () => {
  const { load } = createModuleLoader();
  const { createPermanentJarUrl } = load('../src/features/live/links.ts');
  const link = { id: randomUUID(), key: randomBytes(32).toString('hex') };
  const url = createPermanentJarUrl(
    { ...link, session: credentials() },
    'http://localhost:3000',
  );
  const renewed = createPermanentJarUrl(
    { ...link, session: credentials() },
    'http://localhost:3000',
  );
  assert.equal(url, renewed);
  const params = new URL(url).searchParams;
  assert.equal(params.get('overlay'), link.id);
  assert.equal(params.get('key'), link.key);
  assert.equal(params.has('session'), false);
  assert.equal(params.has('token'), false);
  assert.equal(new URL(url).hash, '');
});

test('Un fallo temporal no crea sesiones anonimas por fuera del servidor autenticado', async () => {
  const instance = browser();
  let requests = 0;
  instance.context.fetch = async () => {
    requests++;
    return { ok: false, json: async () => ({ error: 'Backend no disponible' }) };
  };
  await assert.rejects(instance.getAccountSession(signal()), /Backend no disponible/);
  assert.equal(requests, 1);
});

test('Un montaje cancelado descarta respuestas tardias', async () => {
  const instance = browser();
  let finish;
  instance.context.fetch = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  const controller = new AbortController();
  const pending = instance.getAccountSession(controller.signal);
  controller.abort();
  finish({ ok: true, json: async () => credentials() });
  await assert.rejects(pending, { name: 'AbortError' });
});

test('Cambiar de cuenta consulta de nuevo al servidor y no conserva la identidad anterior', async () => {
  const instance = browser();
  const first = await instance.getAccountSession(signal());
  const second = credentials();
  instance.context.fetch = async () => ({ ok: true, json: async () => second });
  assert.equal((await instance.getAccountSession(signal())).id, second.id);
  assert.notEqual(first.id, second.id);
});

test('Una respuesta incompleta nunca habilita los controles', async () => {
  const instance = browser();
  instance.context.fetch = async () => ({
    ok: true,
    json: async () => ({ id: 'missing-keys' }),
  });
  await assert.rejects(instance.getAccountSession(signal()), /válida/);
});
