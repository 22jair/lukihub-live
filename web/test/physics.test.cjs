const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function world(options = {}) {
  const context = { window: {} };
  vm.runInNewContext(
    fs.readFileSync(path.resolve(__dirname, '../public/shared/physics.js'), 'utf8'),
    context,
  );
  return context.window.OverlayPhysics.createPile({
    center: 210,
    floor: 520,
    halfWidth: () => 145,
    ...options,
  });
}
test('Fisica: gravedad, suelo y limites laterales', () => {
  const pile = world();
  const body = pile.add({ x: 210, y: 40, vx: 400 });
  pile.step(1 / 60);
  assert.ok(body.y > 40);
  for (let i = 0; i < 1000; i++) pile.step(1 / 60);
  assert.ok(body.x >= 84 && body.x <= 336);
  assert.ok(body.y <= 501);
  assert.ok(body.y > 498);
});
test('Fisica: dos regalos se apilan sin atravesarse', () => {
  const pile = world();
  const a = pile.add({ x: 210, y: 450 }),
    b = pile.add({ x: 210, y: 390 });
  for (let i = 0; i < 900; i++) pile.step(1 / 60);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 37.5);
  assert.ok(a.y <= 501 && b.y <= 501);
});
test('Fisica: capacidad, entradas invalidas, sacudida y limpieza', () => {
  const pile = world({ maxBodies: 3 });
  assert.equal(pile.add({ x: NaN, y: 0 }), null);
  assert.equal(pile.add({ x: 210, y: 0, r: -1 }), null);
  for (let i = 0; i < 3; i++) pile.add({ x: 180 + i * 30, y: 50 + i * 50 });
  assert.equal(pile.add({ x: 210, y: 0 }), null);
  pile.shake(() => 0.8);
  assert.ok(pile.bodies.every((b) => b.vy < 0));
  for (let i = 0; i < 1500; i++) pile.step(i % 2 ? 1 / 60 : 20);
  assert.ok(pile.bodies.every((b) => [b.x, b.y, b.vx, b.vy].every(Number.isFinite)));
  pile.clear();
  assert.equal(pile.bodies.length, 0);
});
test('Fisica: 500 cuerpos con busqueda espacial local', () => {
  const pile = world({ maxBodies: 500 });
  for (let i = 0; i < 500; i++)
    pile.add({ x: 76 + (i % 22) * 12, y: 510 - Math.floor(i / 22) * 12, r: 5.8 });
  for (let i = 0; i < 40; i++) pile.step(1 / 30);
  assert.equal(pile.bodies.length, 500);
  assert.ok(pile.bodies.every((b) => [b.x, b.y, b.vx, b.vy].every(Number.isFinite)));
  assert.ok(
    pile.pairChecks < 60000,
    'La rejilla evita comparar todos los pares en cada pasada',
  );
});
test('Fisica: los regalos asentados no cambian por nuevos impactos', () => {
  const pile = world();
  const base = pile.add({ x: 210, y: 400, r: 8 });
  for (let i = 0; i < 240; i++) pile.step(1 / 60);
  assert.equal(base.sleeping, true);
  const position = { x: base.x, y: base.y, angle: base.angle };
  for (let n = 0; n < 25; n++) {
    pile.add({ x: 202 + (n % 3) * 8, y: 200 - n * 3, r: 8, vx: 20 });
    for (let i = 0; i < 180; i++) pile.step(1 / 60);
  }
  assert.deepEqual({ x: base.x, y: base.y, angle: base.angle }, position);
  assert.equal(base.sleeping, true);
  pile.shake(() => 0.8);
  assert.equal(base.sleeping, false);
  pile.step(1 / 60);
  assert.notEqual(base.y, position.y);
});
