const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(
  path.join(__dirname, '../public/overlays/bombonera-navidad/live.js'),
  'utf8',
);

function viewer(
  search = '?live=1&session=source-session&token=view-key',
  hash = '',
  options = {},
) {
  const sockets = [];
  const rendered = [];
  const messages = [];
  const retries = new Map();
  let cleared = 0;
  let leave;
  const context = {
    location: { search, hash, origin: options.origin || 'http://127.0.0.1:3000' },
    URL,
    URLSearchParams,
    AbortController,
    fetch: options.fetch,
    JarDiagnostics: { set: (text) => messages.push(text) },
    GiftJar: {
      clear() {
        cleared++;
        rendered.length = 0;
      },
      async dropLiveGift(gift, count, options) {
        rendered.push({ ...gift, count, immediate: options.immediate });
      },
    },
    WebSocket: class {
      constructor(url) {
        this.url = url;
        sockets.push(this);
      }
      close() {
        this.closed = true;
      }
    },
    setTimeout(callback, delay) {
      if (delay < 1000) {
        queueMicrotask(callback);
        return 0;
      }
      const id = Symbol();
      retries.set(id, callback);
      return id;
    },
    clearTimeout: (id) => retries.delete(id),
    addEventListener(_, callback) {
      leave = callback;
    },
    console,
  };
  context.window = context;
  Object.defineProperty(context, 'sessionStorage', {
    get() {
      throw new Error('storage must not be read');
    },
  });
  vm.runInNewContext(code, context);
  return {
    sockets,
    rendered,
    messages,
    retries,
    leave: () => leave(),
    get cleared() {
      return cleared;
    },
    emit(event) {
      sockets.at(-1).onmessage({ data: JSON.stringify(event) });
    },
  };
}

test('Una fuente permanente resuelve sin cookies y recibe una sesion nueva con la misma URL', async () => {
  const id = '12345678-1234-4234-8234-123456789abc';
  const key = 'a'.repeat(64);
  const search = '?live=1&overlay=' + id + '&key=' + key;
  let current = {
    session: '11111111-1111-4111-8111-111111111111',
    token: 'b'.repeat(64),
  };
  const calls = [];
  const source = viewer(search, '', {
    fetch: async (url, options) => {
      calls.push({ url, options });
      return { ok: true, json: async () => current };
    },
  });
  await new Promise(setImmediate);
  assert.equal(source.sockets.length, 1);
  assert.equal(calls[0].url, '/api/overlay-source/' + id);
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.headers.authorization, 'Bearer ' + key);
  assert.match(source.sockets[0].url, /11111111-1111/);
  source.sockets[0].onclose({ code: 4401 });
  assert.equal(source.retries.size, 1);
  current = { session: '22222222-2222-4222-8222-222222222222', token: 'c'.repeat(64) };
  const [timer, retry] = source.retries.entries().next().value;
  source.retries.delete(timer);
  retry();
  await new Promise(setImmediate);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].options.headers.authorization, 'Bearer ' + key);
  assert.match(source.sockets[1].url, /22222222-2222/);
  assert.equal(source.retries.size, 0);
  source.leave();
});

test('El enlace permanente espera la preparacion del panel y una clave invalida no abre sockets', async () => {
  const pending = viewer('?live=1&overlay=own-id&key=private-key', '', {
    fetch: async () => ({ ok: true, json: async () => ({ session: null, token: null }) }),
  });
  await new Promise(setImmediate);
  assert.equal(pending.sockets.length, 0);
  assert.equal(pending.retries.size, 1);
  assert.match(pending.messages.at(-1), /panel de Live/);
  pending.leave();
  const invalid = viewer('?live=1&overlay=own-id&key=wrong-key', '', {
    fetch: async () => ({ ok: false, status: 404 }),
  });
  await new Promise(setImmediate);
  assert.equal(invalid.sockets.length, 0);
  assert.equal(invalid.retries.size, 0);
  assert.match(invalid.messages.at(-1), /incorrecto/);
  invalid.leave();
});

test('Cerrar la fuente cancela la resolucion y descarta respuestas tardias', async () => {
  let finish, signal;
  const source = viewer('?live=1&overlay=own-id&key=private-key', '', {
    fetch: (_, options) => {
      signal = options.signal;
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  });
  source.leave();
  assert.equal(signal.aborted, true);
  finish({
    ok: true,
    json: async () => ({
      session: '11111111-1111-4111-8111-111111111111',
      token: 'a'.repeat(64),
    }),
  });
  await new Promise(setImmediate);
  assert.equal(source.sockets.length, 0);
  assert.equal(source.retries.size, 0);
});

test('La fuente lee la URL completa sin cookies ni almacenamiento, también sin fragmento', () => {
  const external = viewer();
  assert.match(external.sockets[0].url, /session=source-session&token=view-key/);
  const old = viewer('?live=1', '#session=old-source&token=old-key');
  assert.match(old.sockets[0].url, /session=old-source&token=old-key/);
});

test('Cada apertura comienza en cero; reconectar conserva solo sus regalos nuevos', async () => {
  const source = viewer();
  source.emit({
    type: 'jar-state',
    gifts: [{ giftId: 'rose', name: 'Rosa', count: 32 }],
  });
  await new Promise(setImmediate);
  const count = () => source.rendered.reduce((sum, gift) => sum + gift.count, 0);
  assert.equal(count(), 0);
  assert.equal(new URL(source.sockets[0].url).searchParams.get('replay'), '0');
  source.emit({ type: 'gift', id: 'new-1', giftId: 'rose', count: 2, name: 'Rosa' });
  await new Promise(setImmediate);
  assert.equal(count(), 2);
  source.emit({
    type: 'jar-state',
    gifts: [{ giftId: 'rose', name: 'Rosa', count: 34 }],
  });
  await new Promise(setImmediate);
  assert.equal(count(), 2);
  const independent = viewer();
  assert.equal(independent.rendered.length, 0);
  source.sockets[0].onclose({ code: 1006 });
  const [timer, retry] = source.retries.entries().next().value;
  source.retries.delete(timer);
  retry();
  assert.equal(source.sockets.length, 2);
  source.emit({ type: 'gift', id: 'new-1', giftId: 'rose', count: 2, name: 'Rosa' });
  await new Promise(setImmediate);
  assert.equal(count(), 2, 'No duplica un evento ya recibido');
  source.emit({ type: 'jar-state', gifts: [] });
  assert.equal(count(), 0);
  source.leave();
  independent.leave();
});

test('Una clave vencida informa el motivo y no reconecta indefinidamente', () => {
  const source = viewer();
  source.sockets[0].onclose({ code: 4401 });
  assert.match(source.messages.at(-1), /Enlace vencido o incorrecto/);
  assert.equal(source.retries.size, 0);
});

test('La fuente publicada usa WSS en su dominio y conserva las claves de lectura', () => {
  const source = viewer(undefined, '', { origin: 'https://live.example.test' });
  const url = new URL(source.sockets[0].url);
  assert.equal(url.origin, 'wss://live.example.test');
  assert.equal(url.pathname, '/events');
  assert.equal(url.searchParams.get('session'), 'source-session');
  assert.equal(url.searchParams.get('token'), 'view-key');
  assert.equal(url.searchParams.get('replay'), '0');
  source.leave();
});

test('La fuente avisa de un enlace incompleto antes de intentar conectar', () => {
  const source = viewer('?live=1');
  assert.equal(source.sockets.length, 0);
  assert.match(source.messages.at(-1), /Enlace incompleto/);
});

test('El diagnóstico aparece solo al solicitarlo y detecta errores de JavaScript', () => {
  const diagnostics = fs.readFileSync(
    path.join(__dirname, '../public/overlays/bombonera-navidad/diagnostics.js'),
    'utf8',
  );
  const output = { style: {}, setAttribute() {} };
  let created = 0;
  let onError;
  const context = {
    location: { search: '?debug=1' },
    document: {
      createElement() {
        created++;
        return output;
      },
      body: { appendChild() {} },
    },
    window: {
      addEventListener(name, callback) {
        if (name === 'error') onError = callback;
      },
    },
  };
  vm.runInNewContext(diagnostics, context);
  assert.equal(created, 1);
  assert.match(output.textContent, /Página cargada/);
  onError();
  assert.match(output.textContent, /Error de JavaScript/);
  context.location.search = '?live=1';
  vm.runInNewContext(diagnostics, context);
  assert.equal(created, 1);
});
