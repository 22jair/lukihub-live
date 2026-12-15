const test = require('node:test');
const assert = require('node:assert/strict');
const id = '11111111-2222-3333-4444-555555555555';
const token = 'a'.repeat(64);

test('Fuente LIVE: apertura, barra de 15 segundos, cola sin reinicios y vuelta al diseño cerrado', async () => {
  const { connectFortuneSource } =
    await import('../public/overlays/fortune-cookie/live.mjs');
  const nodes = new Map(),
    sockets = [],
    timers = new Map();
  const node = (selector) => {
    if (!nodes.has(selector))
      nodes.set(selector, {
        hidden: true,
        dataset: {},
        style: {},
        querySelector: node,
        isConnected: true,
      });
    return nodes.get(selector);
  };
  const root = node('root');
  root.ownerDocument = {
    createElement() {
      throw new Error('El estilo clásico no monta copos');
    },
  };
  let fetches = 0,
    nextTimer = 0;
  const environment = {
    location: { origin: 'https://live.test' },
    matchMedia: () => ({ matches: true }),
    fetch: async (url, options) => {
      fetches++;
      assert.equal(options.credentials, 'omit');
      return {
        ok: true,
        status: 200,
        json: async () => ({ live: { session: id, token } }),
      };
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
    setTimeout(callback) {
      timers.set(++nextTimer, callback);
      return nextTimer;
    },
    clearTimeout(timer) {
      timers.delete(timer);
    },
  };
  const disconnect = connectFortuneSource({
    root,
    settings: { theme: 'classic' },
    id,
    key: token,
    environment,
  });
  await new Promise(setImmediate);
  assert.equal(new URL(sockets[0].url).searchParams.get('channel'), 'fortune');
  sockets[0].onopen();
  const send = (state) => sockets.at(-1).onmessage({ data: JSON.stringify(state) });
  const active = {
    id: 'turn-1',
    user: 'Pepito',
    phrase: { id: 'amor-1' },
    phase: 'opening',
    remainingMs: 1300,
    deadline: 1300,
  };
  send({ type: 'fortune-state', active, pending: 0 });
  assert.equal(root.dataset.phase, 'opening');
  assert.equal(node('.fortune-paper').hidden, true);
  send({
    type: 'fortune-state',
    active: { ...active, phase: 'revealed', remainingMs: 15000, deadline: 16300 },
    pending: 0,
  });
  assert.equal(root.dataset.phase, 'revealed');
  assert.equal(node('.fortune-paper').hidden, false);
  assert.equal(node('.fortune-timer-label').textContent, 'Volviendo a la galleta');
  assert.equal(node('.fortune-recipient').textContent, 'Pepito');
  assert.match(node('span').style.animation, /15000ms linear 0ms/);
  node('span').style.animation = 'sin reiniciar';
  send({
    type: 'fortune-state',
    active: { ...active, phase: 'revealed', remainingMs: 12000, deadline: 16300 },
    pending: 9,
  });
  assert.equal(node('span').style.animation, 'sin reiniciar');
  assert.equal(node('.fortune-timer-label').textContent, 'Siguiente galleta');
  assert.equal(fetches, 1, 'Los regalos no añaden consultas HTTP');
  assert.equal(timers.size, 0, 'No hay sondeo en reposo');
  const late = sockets[0].onmessage;
  sockets[0].onclose({ code: 1006 });
  assert.equal(timers.size, 1);
  const [timer, reconnect] = timers.entries().next().value;
  timers.delete(timer);
  reconnect();
  await new Promise(setImmediate);
  assert.equal(fetches, 2);
  assert.equal(sockets.length, 2);
  late({ data: JSON.stringify({ type: 'fortune-state', active: null }) });
  assert.equal(root.dataset.phase, 'revealed');
  send({
    type: 'fortune-state',
    active: { ...active, phase: 'revealed', remainingMs: 10000, deadline: 50000 },
  });
  assert.match(node('span').style.animation, /linear -5000ms/);
  send({ type: 'fortune-state', active: null, pending: 0 });
  assert.equal(root.dataset.phase, 'idle');
  assert.equal(node('.fortune-paper').hidden, true);
  assert.equal(node('.fortune-timer').hidden, true);
  disconnect();
  assert.equal(sockets[1].closed, true);
  assert.equal(timers.size, 0);
});
