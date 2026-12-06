const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

test('La jarra recibe eventos, conserva cantidades y descarta duplicados', async () => {
  let socket, onLeave;
  const drops = [];
  const context = {
    location: {
      search: '?live=1',
      hostname: '127.0.0.1',
      origin: 'http://127.0.0.1:3000',
      hash: '#session=own-session&token=own-view-key',
    },
    URLSearchParams,
    URL,
    WebSocket: class {
      constructor(url) {
        this.url = url;
        socket = this;
      }
      close() {
        this.closed = true;
      }
    },
    GiftJar: {
      dropLiveGift(gift, count) {
        drops.push({ ...gift, count });
      },
    },
    setTimeout(fn) {
      queueMicrotask(fn);
      return 1;
    },
    clearTimeout() {},
    addEventListener(_, fn) {
      onLeave = fn;
    },
    console,
  };
  context.window = context;
  vm.runInNewContext(
    fs.readFileSync(
      path.join(__dirname, '../public/overlays/bombonera-navidad/live.js'),
      'utf8',
    ),
    context,
  );
  assert.match(socket.url, /events\?session=own-session&token=own-view-key/);
  const emit = (event) => socket.onmessage({ data: JSON.stringify(event) });
  emit(null);
  emit({
    type: 'gift',
    id: '1',
    giftId: '5655',
    count: 25,
    name: 'Rosa',
    imageUrl: 'https://cdn.example.test/rose.png',
  });
  emit({
    type: 'gift',
    id: '1',
    giftId: '5655',
    count: 25,
    name: 'Rosa',
    imageUrl: 'https://cdn.example.test/rose.png',
  });
  emit({
    type: 'gift',
    id: '2',
    giftId: '9000',
    count: 3,
    name: 'Rosa',
    imageUrl: 'https://cdn.example.test/other-rose.png',
  });
  emit({ type: 'gift', id: '3', count: -1 });
  emit({ type: 'status', state: 'connected' });
  await new Promise(setImmediate);
  assert.equal(
    drops.filter((x) => x.giftId === '5655').reduce((sum, x) => sum + x.count, 0),
    25,
  );
  assert.equal(
    drops.filter((x) => x.giftId === '9000').reduce((sum, x) => sum + x.count, 0),
    3,
  );
  assert.deepEqual(
    drops.map(({ count }) => count),
    [25, 3],
  );
  assert.ok(
    drops
      .filter((x) => x.giftId === '5655')
      .every((x) => x.imageUrl === 'https://cdn.example.test/rose.png'),
  );
  assert.ok(
    drops
      .filter((x) => x.giftId === '9000')
      .every((x) => x.imageUrl === 'https://cdn.example.test/other-rose.png'),
  );
  onLeave();
  assert.equal(socket.closed, true);
});

test('El modo de pruebas visuales no abre conexiones de eventos', () => {
  let count = 0;
  vm.runInNewContext(
    fs.readFileSync(
      path.join(__dirname, '../public/overlays/bombonera-navidad/live.js'),
      'utf8',
    ),
    {
      window: {},
      location: { search: '?panel=1' },
      URLSearchParams,
      WebSocket: class {
        constructor() {
          count++;
        }
      },
    },
  );
  assert.equal(count, 0);
});

test('Una URL genérica de jarra nunca se suscribe a eventos globales', () => {
  let count = 0;
  const code = fs.readFileSync(
    path.join(__dirname, '../public/overlays/bombonera-navidad/live.js'),
    'utf8',
  );

  for (const hash of ['', '#session=own-session', '#token=only-key']) {
    vm.runInNewContext(code, {
      window: {},
      location: { search: '?live=1', hash },
      URLSearchParams,
      WebSocket: class {
        constructor() {
          count++;
        }
      },
    });
  }
  assert.equal(count, 0);
});
