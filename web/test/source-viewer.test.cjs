const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(
  path.join(__dirname, '../public/overlays/bombonera-navidad/live.js'),
  'utf8',
);

function viewer(search = '?live=1&session=source-session&token=view-key', hash = '') {
  const sockets = [];
  const rendered = [];
  const messages = [];
  const retries = new Map();
  let cleared = 0;
  const context = {
    location: { search, hash, hostname: '127.0.0.1' },
    URLSearchParams,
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
    addEventListener() {},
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
    get cleared() {
      return cleared;
    },
    emit(event) {
      sockets.at(-1).onmessage({ data: JSON.stringify(event) });
    },
  };
}

test('La fuente lee la URL completa sin cookies ni almacenamiento, también sin fragmento', () => {
  const external = viewer();
  assert.match(external.sockets[0].url, /session=source-session&token=view-key/);
  const old = viewer('?live=1', '#session=old-source&token=old-key');
  assert.match(old.sockets[0].url, /session=old-source&token=old-key/);
});

test('Una fuente nueva restaura el acumulado y una reconexión reemplaza la pila sin duplicarla', async () => {
  const source = viewer();
  source.emit({
    type: 'jar-state',
    gifts: [{ giftId: 'rose', name: 'Rosa', count: 32 }],
  });
  await new Promise(setImmediate);
  const count = () => source.rendered.reduce((sum, gift) => sum + gift.count, 0);
  assert.equal(count(), 32);
  assert.ok(source.rendered.every((gift) => gift.immediate && gift.count <= 20));
  source.emit({ type: 'gift', id: 'new-1', giftId: 'rose', count: 2, name: 'Rosa' });
  await new Promise(setImmediate);
  assert.equal(count(), 34);
  source.emit({
    type: 'jar-state',
    gifts: [{ giftId: 'rose', name: 'Rosa', count: 34 }],
  });
  await new Promise(setImmediate);
  assert.equal(source.cleared, 2);
  assert.equal(count(), 34);
  source.emit({ type: 'jar-state', gifts: [] });
  assert.equal(count(), 0);
});

test('Una clave vencida informa el motivo y no reconecta indefinidamente', () => {
  const source = viewer();
  source.sockets[0].onclose({ code: 4401 });
  assert.match(source.messages.at(-1), /Enlace vencido o incorrecto/);
  assert.equal(source.retries.size, 0);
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
