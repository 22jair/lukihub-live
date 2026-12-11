const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');
const { renderToStaticMarkup } = require('react-dom/server');
const base = '../public/overlays/fortune-cookie/';

test('La demo y el panel muestran las 180 predicciones y su configuración sin servicios externos', () => {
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
  for (const path of [
    '../src/app/galleta/page.tsx',
    '../src/app/panel/overlays/galleta/page.tsx',
  ]) {
    const page = load(path).default;
    const html = renderToStaticMarkup(page());
    assert.equal((html.match(/<li(?:\s|>)/g) || []).length, 180);
    assert.equal((html.match(/type="checkbox"/g) || []).length, 6);
    assert.equal((html.match(/checked=""/g) || []).length, 7);
    assert.equal((html.match(/type="radio"/g) || []).length, 2);
    assert.match(html, /Estilo de la galleta/);
    assert.match(html, /Clásico/);
    assert.match(html, /Navideño/);
    assert.match(html, /data-theme="classic"/);
    assert.match(html, /src="\/images\/default-avatar\.webp"/);
    assert.match(html, /180 predicciones habilitadas/);
    assert.match(html, /Simular donita de 30 puntos/);
    assert.match(html, /Donita · 30 puntos/);
    assert.match(html, /Nombre del participante/);
    assert.match(html, /value="María"/);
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
