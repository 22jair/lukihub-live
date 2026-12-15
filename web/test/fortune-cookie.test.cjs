const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');
const { renderToStaticMarkup } = require('react-dom/server');
const base = '../public/overlays/fortune-cookie/';

// Ejecuta el componente real: los hooks solo mantienen estado y efectos entre
// renders; matchMedia y el reloj son los límites del navegador simulados.
function createFortunePanelHarness(reducedMotion, { props, fetch } = {}) {
  const slots = [];
  const listeners = new Set();
  const timers = new Map();
  const preference = {
    matches: reducedMotion,
    addEventListener(name, listener) {
      assert.equal(name, 'change');
      listeners.add(listener);
    },
    removeEventListener(name, listener) {
      assert.equal(name, 'change');
      listeners.delete(listener);
    },
  };
  let cursor;
  let pending;
  let tree;
  let timerId = 0;
  const browserWindow = {
    matchMedia(query) {
      assert.equal(query, '(prefers-reduced-motion: reduce)');
      return preference;
    },
    setTimeout(callback) {
      if (this !== browserWindow) throw new TypeError('Illegal invocation');
      timers.set(++timerId, callback);
      return timerId;
    },
    clearTimeout(id) {
      if (this !== browserWindow) throw new TypeError('Illegal invocation');
      timers.delete(id);
    },
  };
  const { load } = createModuleLoader(
    {
      fetch,
      window: browserWindow,
      setTimeout: browserWindow.setTimeout,
      clearTimeout: browserWindow.clearTimeout,
    },
    {
      react: {
        useState(initial) {
          const index = cursor++;
          if (!(index in slots)) {
            slots[index] = typeof initial === 'function' ? initial() : initial;
          }
          return [
            slots[index],
            (next) => {
              slots[index] = typeof next === 'function' ? next(slots[index]) : next;
            },
          ];
        },
        useRef(initial) {
          const index = cursor++;
          return (slots[index] ??= { current: initial });
        },
        useEffect(effect, dependencies) {
          const index = cursor++;
          const previous = slots[index];
          if (!previous || dependencies.some((value, i) => value !== previous.deps[i])) {
            pending.push(() => {
              previous?.cleanup?.();
              slots[index] = { deps: dependencies, effect, cleanup: effect() };
            });
          }
        },
      },
    },
  );
  const { FortunePanel } = load('../src/features/fortune-cookie/fortune-panel.tsx');
  function render() {
    cursor = 0;
    pending = [];
    tree = FortunePanel(props);
    pending.forEach((effect) => effect());
  }
  function find(node, predicate) {
    if (Array.isArray(node)) return node.flatMap((child) => find(child, predicate));
    if (!node || typeof node !== 'object') return [];
    return [...(predicate(node) ? [node] : []), ...find(node.props?.children, predicate)];
  }
  render();
  return {
    inputProps(id) {
      return find(tree, (node) => node.type === 'input' && node.props.id === id)[0].props;
    },
    changeInput(id, target) {
      this.inputProps(id).onChange({ target });
      render();
    },
    chooseTheme(value) {
      find(
        tree,
        (node) => node.type === 'input' && node.props.value === value,
      )[0].props.onChange();
      render();
    },
    click(label) {
      find(
        tree,
        (node) => node.type === 'button' && node.props.children === label,
      )[0].props.onClick();
      render();
    },
    async clickAsync(label) {
      const action = find(
        tree,
        (node) => node.type === 'button' && node.props.children === label,
      )[0].props.onClick();
      render();
      await action;
      render();
    },
    giftOptions() {
      return find(tree, (node) => node.type === 'select')[0].props.children;
    },
    frameProps() {
      return find(tree, (node) =>
        node.props?.className?.split(' ').includes('fortune-card'),
      )[0].props;
    },
    reveal() {
      const callbacks = [...timers.values()];
      timers.clear();
      callbacks.forEach((callback) => callback());
      render();
    },
    setReducedMotion(value) {
      preference.matches = value;
      [...listeners].forEach((listener) => listener({ matches: value }));
      render();
    },
    snowflakes: () => find(tree, (node) => node.props?.className === 'fortune-snowflake'),
    listenerCount: () => listeners.size,
    finishSnow() {
      this.snowflakes().at(-1).props.onAnimationEnd();
      render();
    },
    replayEffects() {
      const effects = slots.filter((slot) => slot?.effect);
      effects.forEach((slot) => slot.cleanup?.());
      effects.forEach((slot) => {
        slot.cleanup = slot.effect();
      });
      render();
    },
    unmount() {
      slots.forEach((slot) => slot?.cleanup?.());
    },
    timerCount: () => timers.size,
  };
}

test('Temporizadores del navegador: montar, limpiar y volver a montar conserva el contexto Window', () => {
  const panel = createFortunePanelHarness(false);
  assert.doesNotThrow(
    () => panel.replayEffects(),
    'La limpieza inicial de Strict Mode no lanza Illegal invocation',
  );
  panel.click('Simular donita de 30 puntos');
  assert.equal(panel.timerCount(), 1);
  panel.click('Reiniciar vista');
  assert.equal(panel.timerCount(), 0);
  panel.click('Simular donita de 30 puntos');
  panel.reveal();
  assert.equal(panel.timerCount(), 1);
  panel.unmount();
  assert.equal(panel.timerCount(), 0);
});

test('Catálogo: actualiza el nombre del regalo seleccionado antes de guardar sin otra selección', async () => {
  for (const available of [true, false]) {
    let saved;
    const panel = createFortunePanelHarness(false, {
      props: {
        sourceUrl: 'https://live.test/source',
        gifts: available ? [{ id: '5879', name: 'Doughnut' }] : [],
        initialSettings: {
          theme: 'classic',
          background: 'theme',
          categories: ['amor'],
          gift: { id: '5879', name: 'Donita' },
        },
      },
      fetch: async (url, options) => {
        assert.equal(url, '/api/fortune-cookie');
        saved = JSON.parse(options.body);
        return { ok: true, json: async () => ({}) };
      },
    });
    const expected = available ? 'Doughnut' : 'Donita';
    assert.ok(JSON.stringify(panel.giftOptions()).includes(expected));
    await panel.clickAsync('Guardar configuración');
    assert.deepEqual(saved.gift, { id: '5879', name: expected });
  }
});

test('Fondo: checkbox transparente deshabilita el color y recupera la elección anterior', () => {
  const panel = createFortunePanelHarness(false);
  const color = () => panel.inputProps('fortune-background-color');
  assert.equal(color().value, '#463929');
  assert.equal(color().disabled, false);
  assert.equal(panel.frameProps()['data-transparent'], false);
  panel.chooseTheme('christmas');
  assert.equal(color().value, '#2d5140');
  panel.changeInput('fortune-background-color', { value: '#123456' });
  panel.changeInput('fortune-transparent', { checked: true });
  assert.equal(color().disabled, true);
  assert.equal(panel.frameProps()['data-transparent'], true);
  assert.equal(panel.inputProps('fortune-transparent').checked, true);
  panel.changeInput('fortune-transparent', { checked: false });
  assert.equal(color().value, '#123456');
  assert.equal(panel.frameProps()['data-transparent'], false);
  assert.equal(color().disabled, false);
});

test('Movimiento reducido: no monta nieve; desactivarlo requiere otra simulación', () => {
  const panel = createFortunePanelHarness(true);
  panel.chooseTheme('christmas');
  panel.click('Simular donita de 30 puntos');
  assert.equal(panel.snowflakes().length, 0);
  assert.equal(panel.listenerCount(), 0);
  panel.reveal();
  panel.setReducedMotion(false);
  assert.equal(panel.snowflakes().length, 0);
  panel.reveal();
  panel.click('Simular donita de 30 puntos');
  assert.equal(panel.snowflakes().length, 12);
  assert.equal(panel.listenerCount(), 1);
  panel.reveal();
  assert.equal(panel.snowflakes().length, 12);
  panel.finishSnow();
  assert.equal(panel.snowflakes().length, 0);
  assert.equal(panel.listenerCount(), 0);
});

test('Activar movimiento reducido durante la nevada retira los copos y su listener', () => {
  const panel = createFortunePanelHarness(false);
  panel.chooseTheme('christmas');
  panel.click('Simular donita de 30 puntos');
  assert.equal(panel.snowflakes().length, 12);
  panel.setReducedMotion(true);
  assert.equal(panel.snowflakes().length, 0);
  assert.equal(panel.listenerCount(), 0);
  panel.reveal();
  panel.setReducedMotion(false);
  assert.equal(panel.snowflakes().length, 0);
  panel.reveal();
  panel.click('Simular donita de 30 puntos');
  assert.equal(panel.snowflakes().length, 12);
  panel.click('Reiniciar vista');
  assert.equal(panel.snowflakes().length, 0);
  assert.equal(panel.listenerCount(), 0);
});

test('La demo pública muestra las 180 predicciones y su configuración sin servicios externos', () => {
  const { load } = createModuleLoader({
    fetch() {
      throw new Error('La demo no debe hacer peticiones');
    },
    WebSocket: class {
      constructor() {
        throw new Error('La demo no debe abrir sockets');
      }
    },
  });
  for (const path of ['../src/app/galleta/page.tsx']) {
    const page = load(path).default;
    const html = renderToStaticMarkup(page());
    assert.equal((html.match(/<li(?:\s|>)/g) || []).length, 180);
    assert.equal((html.match(/type="checkbox"/g) || []).length, 7);
    assert.equal((html.match(/checked=""/g) || []).length, 7);
    assert.equal((html.match(/type="radio"/g) || []).length, 2);
    assert.match(html, /Estilo de la galleta/);
    assert.match(
      html,
      /class="fortune-heading"><h2>Galleta de la suerte<\/h2><\/header>/,
    );
    assert.doesNotMatch(html, /fortune-footer|fortune-signature|fortune-for[" ]/);
    assert.match(html, /Clásico/);
    assert.match(html, /Navideño/);
    assert.match(html, /data-theme="classic"/);
    assert.match(html, /src="\/images\/default-avatar\.webp"/);
    assert.match(html, /180 predicciones habilitadas/);
    assert.match(html, /Simular donita de 30 puntos/);
    assert.match(html, /Donita · 30 puntos/);
    assert.match(html, /Nombre del participante/);
    assert.match(html, /value="Pepito"/);
    assert.match(html, /contenido es predefinido y no se edita/);
    assert.doesNotMatch(
      html,
      /<iframe|<textarea|contenteditable|Enlace privado|Guardar preferencias|Ir a Conexiones/,
    );
  }
});

test('Banco estático: 180 predicciones únicas, 30 por categoría y breves para la escena', async () => {
  const { phrases } = await import(base + 'phrases.mjs');
  const { categories } = await import(base + 'model.mjs');
  assert.equal(phrases.length, 180);
  assert.equal(new Set(phrases.map((phrase) => phrase.id)).size, 180);
  assert.equal(new Set(phrases.map((phrase) => phrase.text)).size, 180);
  for (const { id } of categories)
    assert.equal(phrases.filter((phrase) => phrase.category === id).length, 30);
  assert(phrases.every((phrase) => phrase.text.length <= 160));
});

test('La bolsa respeta categorías y agota sus mensajes antes de repetirlos', async () => {
  const { createPhraseBag } = await import(base + 'phrase-bag.mjs');
  const bag = createPhraseBag(() => 0.5);
  let previous;
  for (let cycle = 0; cycle < 2; cycle++) {
    const picked = [];
    for (let i = 0; i < 30; i++) {
      const phrase = bag.next(['amor']);
      assert.equal(phrase.category, 'amor');
      assert.notEqual(phrase.id, previous);
      previous = phrase.id;
      picked.push(phrase.id);
    }
    assert.equal(new Set(picked).size, 30);
  }
  assert.equal(bag.next(['navidad']).category, 'navidad');
  assert.equal(bag.next([]), null);
  assert.equal(bag.next(['humor']).category, 'humor');
  const mixed = createPhraseBag(() => 0.5);
  const picked = Array.from({ length: 60 }, () => mixed.next(['suerte', 'amistad']));
  assert.equal(new Set(picked.map((phrase) => phrase.id)).size, 60);
  assert.equal(picked.filter((phrase) => phrase.category === 'suerte').length, 30);
  assert.equal(picked.filter((phrase) => phrase.category === 'amistad').length, 30);
});
