import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.mjs';

test('Config: valores locales predeterminados y origen canonico', () => {
  const defaults = loadConfig({});
  assert.equal(defaults.port, 4100);
  assert.equal(defaults.host, '127.0.0.1');
  assert.ok(defaults.allowedOrigins.has('http://127.0.0.1:3000'));
  assert.ok(
    loadConfig({ WEB_ORIGIN: 'http://localhost:3000/' }).allowedOrigins.has(
      'http://localhost:3000',
    ),
  );
});

test('Config: valida puertos y evita usar rutas o credenciales como origen', () => {
  for (const PORT of ['no', '0', '-1', '65536', '4.5']) {
    assert.throws(() => loadConfig({ PORT }), /PORT/);
  }
  for (const WEB_ORIGIN of [
    'file:///tmp',
    'https://user:pass@site.test',
    'https://site.test/path',
    'https://site.test/?a=1',
  ]) {
    assert.throws(() => loadConfig({ WEB_ORIGIN }), /WEB_ORIGIN/);
  }
});
