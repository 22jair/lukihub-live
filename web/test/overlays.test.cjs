// Pruebas del contrato compartido con un DOM minimo. No sustituye una revision visual.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL, fileURLToPath } = require('node:url');
const root = path.resolve(__dirname, '../public');

class Element {
  constructor(tag = 'div') {
    this.tagName = tag;
    this.children = [];
    this.attributes = {};
    this.style = {
      setProperty(k, v) {
        this[k] = v;
      },
    };
    this.classes = new Set();
    this.classList = {
      add: (...names) => names.forEach((name) => this.classes.add(name)),
      remove: (...names) => names.forEach((name) => this.classes.delete(name)),
      contains: (name) => this.classes.has(name),
      toggle: (name, force) => {
        if (force ?? !this.classes.has(name)) this.classes.add(name);
        else this.classes.delete(name);
      },
    };
  }
  set className(value) {
    this.classes = new Set(value.split(/\s+/));
  }
  get className() {
    return [...this.classes].join(' ');
  }
  get parentElement() {
    return this.parent;
  }
  append(...nodes) {
    for (const node of nodes) {
      node.remove?.();
      node.parent = this;
      this.children.push(node);
    }
  }
  remove() {
    if (this.parent)
      this.parent.children = this.parent.children.filter((node) => node !== this);
    this.parent = null;
  }
  before(node) {
    const parent = this.parent,
      index = parent.children.indexOf(this);
    node.parent = parent;
    parent.children.splice(index, 0, node);
  }
  replaceChildren(...nodes) {
    for (const child of this.children) child.parent = null;
    this.children = [];
    this.append(...nodes);
  }
  setAttribute(key, value) {
    this.attributes[key] = value;
    if (key === 'class') this.className = value;
    else this[key] = value;
  }
  getAttribute(key) {
    return this.attributes[key];
  }
  removeAttribute(key) {
    delete this.attributes[key];
  }
  matches(selector) {
    if (selector.startsWith('.')) return this.classes.has(selector.slice(1));
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    return this.tagName === selector;
  }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
  add(option) {
    this.append(option);
    if (this.children.length === 1) this.value = String(option.value);
  }
  getBoundingClientRect() {
    return { width: 420, height: 700 };
  }
  getTotalLength() {
    return 1100;
  }
  getPointAtLength(length) {
    return { x: 180 + Math.sin(length) * 80, y: 100 + length * 0.3 };
  }
  set innerHTML(html) {
    this.replaceChildren();
    const stack = [this],
      voids = new Set(['meta', 'link', 'img', 'input', 'br']);
    for (const token of html.matchAll(/<\/?([\w-]+)([^>]*?)>/g)) {
      if (token[0].startsWith('</')) {
        if (stack.length > 1) stack.pop();
        continue;
      }
      const node = new Element(token[1]);
      for (const attr of token[2].matchAll(/([\w-]+)="([^"]*)"/g))
        node.setAttribute(attr[1], attr[2]);
      stack.at(-1).append(node);
      if (!voids.has(token[1]) && !token[0].endsWith('/>')) stack.push(node);
    }
  }
}

function load(
  name,
  { panel = false, reduced = false, search, width = 420, height = 700 } = {},
) {
  const file = path.join(root, 'overlays', name, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  const body = new Element('body');
  body.innerHTML = html.match(/<body>([\s\S]*)<\/body>/)[1];
  const document = {
    body,
    hidden: false,
    currentScript: null,
    getElementById: (id) => body.querySelector('#' + id),
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
  };
  Element.prototype.animate = function () {
    return { finished: Promise.resolve(), cancel() {} };
  };
  const intervals = new Map(),
    scheduled = new Map(),
    listeners = new Map(),
    frames = new Map();
  let nextId = 0;
  const context = {
    document,
    URL,
    URLSearchParams,
    innerWidth: width,
    innerHeight: height,
    location: { search: search ?? (panel ? '?panel=1' : '') },
    matchMedia: () => ({ matches: reduced }),
    setTimeout(fn, ms) {
      const id = ++nextId;
      if (ms >= 45000) scheduled.set(id, fn);
      else fn();
      return id;
    },
    clearTimeout(id) {
      scheduled.delete(id);
    },
    setInterval(fn) {
      const id = ++nextId;
      intervals.set(id, fn);
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
    requestAnimationFrame(fn) {
      const id = ++nextId;
      frames.set(id, fn);
      return id;
    },
    cancelAnimationFrame(id) {
      frames.delete(id);
    },
    addEventListener(name, fn) {
      listeners.set(name, fn);
    },
    removeEventListener(name) {
      listeners.delete(name);
    },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    Image: class extends Element {
      constructor() {
        super('img');
      }
    },
    Option: class extends Element {
      constructor(text, value) {
        super('option');
        this.textContent = text;
        this.value = value;
      }
    },
    console,
  };
  context.window = context;
  vm.createContext(context);
  for (const match of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    const target = path.resolve(path.dirname(file), match[1]);
    assert.ok(fs.existsSync(target), `Missing resource: ${target}`);
    if (!match[1].endsWith('.js')) continue;
    document.currentScript = { src: pathToFileURL(target).href };
    vm.runInContext(fs.readFileSync(target, 'utf8'), context, { filename: target });
  }
  return {
    context,
    document,
    intervals,
    scheduled,
    listeners,
    frames,
  };
}
test('Árbol: conserva las fotos y la rotación automática en los enlaces anteriores', () => {
  for (const search of ['', '?preview=1', '?panel=1', '?panel=1&overlay=1']) {
    const page = load('arbol-navideno', { search });
    const scene = page.document.querySelector('.tree-scene');
    assert.equal(page.document.querySelector('.overlay-panel'), null);
    assert.equal(page.context.OverlayPreviewControls, undefined);
    assert.equal(page.context.TreeInteractions, undefined);
    assert.equal(scene.querySelectorAll('button').length, 0);
    const cards = scene.querySelectorAll('.mod');
    assert.equal(cards.length, 12);
    for (const image of scene.querySelectorAll('img'))
      assert.ok(fs.existsSync(fileURLToPath(image.src)));
    assert.equal(cards[0].classList.contains('active'), true);
    assert.equal(page.intervals.size, 1);
    page.intervals.values().next().value();
    assert.equal(cards[0].classList.contains('active'), false);
    assert.equal(cards[1].classList.contains('active'), true);
  }
});
for (const reduced of [false, true])
  test(`Bombonera: llenado fisico, tamano fijo y rebose persistente (reduced=${reduced})`, async () => {
    const page = load('bombonera-navidad', { search: '?demo=0', reduced });
    const api = page.context.GiftJar,
      controller = page.context.JarInteractions;
    assert.equal(api.count, 0);
    for (const gift of page.context.JarGifts)
      assert.ok(fs.existsSync(fileURLToPath(gift.image)));
    assert.equal(await controller.execute('drop'), true);
    assert.equal(api.count, 1);
    const firstGift = page.document.getElementById('gifts').children[0];
    const originalSize = firstGift.style.width;
    assert.equal(page.document.getElementById('lid'), null);
    api.setSelected('heart');
    await controller.execute('rain');
    assert.equal(api.count, 9);
    const tokens = page.document.getElementById('gifts').children;
    assert.equal(tokens.length, 9);
    assert.ok(tokens[1].querySelector('img').src.endsWith('corazon.svg'));
    assert.equal(await controller.execute('shake'), false);
    assert.equal(api.shake, undefined);
    assert.equal(api.count, 9);
    const pending = controller.execute('rain');
    assert.equal(await controller.execute('drop'), false);
    await pending;
    assert.equal(api.count, 17);
    assert.equal(await api.drop('invalid', 2), false);
    assert.equal(await api.drop('rose', -1), false);
    assert.equal(await controller.execute('fill'), true);
    const filled = api.stored;
    assert.ok(filled > 17);
    assert.equal(api.count, filled);
    assert.equal(api.spilled, 0);
    assert.equal(api.full, true);
    assert.ok(
      api.surfaceProfile.every((sample) => sample.top <= api.geometry.mouthY + 2),
      'No quedan huecos grandes en la boca al activar el rebose',
    );
    assert.ok(
      api.surfaceProfile.filter((sample) => sample.top <= sample.target).length >= 7,
      'El contenido forma un monticulo sobre el borde',
    );
    assert.equal(
      api.geometry.floorY,
      571,
      'El piso coincide con el extremo inferior de la base',
    );
    assert.equal(api.geometry.sceneWidth, 420);
    assert.equal(
      api.geometry.jarOffsetX,
      0,
      'La jarra conserva su tamano y queda centrada',
    );
    assert.equal(page.document.getElementById('gifts').children.length, filled);
    assert.equal(
      firstGift.style.width,
      originalSize,
      'El tamano del primer regalo no cambia al llenar',
    );
    assert.ok(
      page.document
        .getElementById('gifts')
        .children.every((node) => node.style.width === '13px'),
    );
    const settled = page.document
      .getElementById('gifts')
      .children.map((node) => node.style.transform);
    await controller.execute('overflow');
    assert.equal(api.count, filled + 30);
    assert.equal(api.stored, filled);
    assert.equal(api.spilled, 30);
    await api.drop('heart', 70);
    assert.equal(api.count, filled + 100);
    assert.equal(api.stored, filled);
    assert.equal(api.spilled, 100);
    assert.deepEqual(
      page.document.getElementById('gifts').children.map((node) => node.style.transform),
      settled,
      'El rebose no recoloca la pila',
    );
    assert.equal(page.document.getElementById('gifts').children.length, filled);
    assert.equal(page.document.getElementById('overflowGifts').children.length, 100);
    assert.equal(api.onFloor, 100);
    assert.ok(
      page.document
        .getElementById('overflowGifts')
        .children.every((node) => node.style.width === '13px'),
    );
    const landings = page.document
      .getElementById('overflowGifts')
      .children.map((node) =>
        Number(node.style.transform.match(/translate\(([-\d.]+)px/)[1]),
      );
    const left = landings.filter((x) => x < api.geometry.sceneWidth / 2 - 100),
      right = landings.filter((x) => x > api.geometry.sceneWidth / 2 + 100);
    assert.ok(
      landings.every((x) => x >= 0 && x <= api.geometry.sceneWidth - 13),
      'El rebose permanece dentro del lienzo compacto',
    );
    assert.ok(
      left.length > 5 && right.length > 5,
      'El rebose se distribuye por ambos lados',
    );
    assert.ok(
      Math.max(...left) - Math.min(...left) > 35,
      'Hay caidas a distintas distancias a la izquierda',
    );
    assert.ok(
      Math.max(...right) - Math.min(...right) > 35,
      'Hay caidas a distintas distancias a la derecha',
    );
    for (const id of ['giftCount', 'jarRound', 'fillBar'])
      assert.equal(page.document.getElementById(id), null);
    assert.equal(page.document.querySelector('.jar-title'), null);
    assert.equal(page.document.getElementById('effectLayer').children.length, 0);
    const realImage = 'https://cdn.example.test/live-gift.png';
    await api.dropLiveGift(
      { giftId: 'live-overflow', name: 'Regalo real', imageUrl: realImage },
      2,
    );
    const liveOverflow = page.document.getElementById('overflowGifts').children.slice(-2);
    assert.ok(liveOverflow.every((node) => node.querySelector('img').src === realImage));
    assert.ok(liveOverflow.every((node) => node.style.width === '13px'));
    await controller.execute('drop');
    api.clear();
    assert.equal(api.count, 0);
    assert.equal(page.frames.size, 0);
  });
test('Bombonera: imagen real, tamaño fijo y respaldo si falla el CDN', async () => {
  const page = load('bombonera-navidad', { search: '?demo=0' });
  const api = page.context.GiftJar;
  const imageUrl = 'https://cdn.example.test/gift.png';
  const fallback = page.context.JarGifts.find((gift) => gift.id === 'gift').image;
  assert.equal(
    await api.dropLiveGift({ giftId: 'real-1', name: 'Regalo TikTok', imageUrl }, 2),
    true,
  );
  assert.equal(api.count, 2);
  const tokens = page.document.getElementById('gifts').children;
  assert.ok(tokens.every((node) => node.style.width === '13px'));
  assert.ok(tokens.every((node) => node.querySelector('img').src === imageUrl));
  const image = tokens[0].querySelector('img');
  assert.equal(image.alt, 'Regalo TikTok');
  assert.equal(image.referrerPolicy, 'no-referrer');
  image.onerror();
  assert.equal(image.src, fallback);
  assert.equal(image.onerror, null);
  assert.equal(api.count, 2);

  for (const unsafe of [
    undefined,
    '',
    'javascript:alert(1)',
    'data:image/svg+xml,test',
    'file:///test',
    'https://user:password@example.test/gift.png',
  ]) {
    await api.dropLiveGift({
      giftId: 'missing-image',
      name: 'Sin imagen',
      imageUrl: unsafe,
    });
    assert.equal(tokens.at(-1).querySelector('img').src, fallback);
  }
  assert.equal(await api.dropLiveGift(null), false);
  api.clear();
  assert.equal(api.count, 0);
});

test('Bombonera: panel con imagen seleccionable, reinicio y recuperacion', async () => {
  const page = load('bombonera-navidad', { search: '?panel=1&demo=0' });
  const api = page.context.GiftJar,
    panel = page.document.querySelector('.overlay-panel');
  const select = panel.querySelector('.panel-field').querySelector('select');
  assert.equal(select.children.length, 6);
  select.value = 'bear';
  select.onchange();
  const task = panel.querySelector('.panel-run').onclick();
  assert.equal(select.disabled, true);
  await task;
  assert.equal(api.count, 1);
  assert.ok(
    page.document
      .getElementById('gifts')
      .children[0].querySelector('img')
      .src.endsWith('osito.svg'),
  );
  panel.querySelector('.panel-reset').onclick();
  assert.equal(api.count, 0);
  assert.deepEqual(
    panel
      .querySelectorAll('.panel-choice')
      .map((choice) => choice.querySelector('input').value),
    ['drop', 'rain', 'fill', 'overflow'],
  );
  const drop = api.drop;
  api.drop = () => {
    throw new Error('drop failed');
  };
  await assert.rejects(page.context.JarInteractions.execute('drop'), /drop failed/);
  api.drop = drop;
  assert.equal(select.disabled, false);
  assert.equal(page.context.JarInteractions.busy, false);
  assert.equal(await page.context.JarInteractions.execute('drop'), true);
});

test('Árbol: centra su lienzo sin imponer el centrado a otros diseños', () => {
  const variants = [
    { width: 360, height: 590, transform: 'translate(0px, 0px) scale(1)' },
    { width: 900, height: 590, transform: 'translate(270px, 0px) scale(1)' },
    { width: 360, height: 900, transform: 'translate(0px, 155px) scale(1)' },
    { width: 180, height: 295, transform: 'translate(0px, 0px) scale(0.5)' },
  ];

  for (const variant of variants) {
    const page = load('arbol-navideno', variant);
    assert.equal(
      page.document.querySelector('.tree-scene').style.transform,
      variant.transform,
    );
  }

  const page = load('arbol-navideno', { width: 900, height: 590 });
  const otherScene = { style: {} };
  const viewport = page.context.OverlayCore.createViewport(otherScene, 360, 590);
  assert.equal(otherScene.style.transform, 'scale(1)');
  viewport.destroy();
});

test('Bombonera: centra el lienzo compacto en fuentes anchas, altas y pequeñas', () => {
  const variants = [
    { width: 420, height: 680, transform: 'translate(0px, 0px) scale(1)' },
    { width: 900, height: 680, transform: 'translate(240px, 0px) scale(1)' },
    { width: 420, height: 900, transform: 'translate(0px, 110px) scale(1)' },
    { width: 210, height: 340, transform: 'translate(0px, 0px) scale(0.5)' },
  ];

  for (const variant of variants) {
    const page = load('bombonera-navidad', { search: '?demo=0', ...variant });
    assert.equal(page.context.GiftJar.scene.style.transform, variant.transform);
  }
});

test('La jarra conserva su simulador en la vista previa', async () => {
  const jar = load('bombonera-navidad', { search: '?preview=1&demo=0', reduced: true });
  const jarControls = jar.context.OverlayPreviewControls;
  const [gift] = jarControls.fields;
  gift.onChange(gift.choices.at(-1).value);
  assert.equal(gift.getValue(), gift.choices.at(-1).value);
  assert.equal(await jarControls.run('drop'), true);
  assert.equal(jar.context.GiftJar.count, 1);
  jarControls.reset();
  assert.equal(jar.context.GiftJar.count, 0);
});

test('Árbol personalizable: permite 13 bolas, centra filas y usa la foto predeterminada', () => {
  const example = load('arbol-navideno');
  const page = load('arbol-navideno', { search: '?custom=1' });
  const tree = page.context.ModTree;
  const ornaments = page.document.getElementById('mods');
  const config = {
    treeColor: '#007641',
    starColor: '#ff8800',
    rows: [1, 3, 4, 4].map((count, row) =>
      Array.from({ length: count }, (_, ball) => ({
        name: 'Bola ' + row + '.' + ball,
        photo: null,
      })),
    ),
  };
  assert.equal(ornaments.children.length, 0);
  assert.equal(tree.applySettings(config), true);
  const starPhoto = page.document.getElementById('star-photo');
  assert.equal(starPhoto.getAttribute('href'), undefined);
  const firstCard = ornaments.children[0];
  tree.applySettings({ ...config, starPhoto: 'https://example.test/streamer.webp' });
  assert.equal(starPhoto.getAttribute('href'), 'https://example.test/streamer.webp');
  assert.equal(ornaments.children[0], firstCard);
  tree.applySettings(config);
  assert.equal(starPhoto.getAttribute('href'), undefined);
  const xPosition = (card) => Number(card.style.cssText.match(/--x:(\d+)px/)[1]);
  assert.equal(xPosition(ornaments.children[0]), 180);
  assert.deepEqual(ornaments.children.slice(4, 8).map(xPosition), [72, 144, 216, 288]);
  assert.match(ornaments.children[0].querySelector('img').src, /default-profile\.webp$/);
  assert.equal(
    page.document
      .getElementById('silk')
      .querySelectorAll('stop')[1]
      .getAttribute('stop-color'),
    '#007641',
  );
  assert.equal(
    page.document
      .getElementById('star-gold')
      .querySelectorAll('stop')[1]
      .getAttribute('stop-color'),
    '#ff8800',
  );
  config.rows[0].push({ name: '', photo: null });
  assert.equal(tree.applySettings(config), true);
  assert.equal(ornaments.children.length, 13);
  config.rows[0].push({ name: '', photo: null });
  assert.equal(tree.applySettings(config), false);
  config.rows = [[], [], [], []];
  tree.applySettings(config);
  assert.equal(page.intervals.size, 0);
  assert.equal(page.document.getElementById('spotlight').hidden, true);
  assert.equal(example.document.getElementById('mods').children.length, 12);
  assert.doesNotMatch(
    example.document.getElementById('mods').children[0].querySelector('img').src,
    /default-profile/,
  );
});
