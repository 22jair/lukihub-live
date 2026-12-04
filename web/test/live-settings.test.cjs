const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createModuleLoader } = require('./load-typescript.cjs');

const root = '../src/features/live/';

function setup() {
  const rows = new Map();
  const calls = [];
  let auth = { status: 'authenticated', user: { id: 'account-a' } };
  let failure = false;
  const authModule = {
    getAuthState: async () => auth,
    async createServerAuthClient(writeCookies = false) {
      calls.push({ method: 'client', writeCookies });
      return {
        from(table) {
          assert.equal(table, 'live_settings');
          return {
            select(columns) {
              assert.equal(columns, 'tiktok_username');
              return {
                eq(column, userId) {
                  assert.equal(column, 'user_id');
                  calls.push({ method: 'read', userId });
                  return {
                    maybeSingle: async () => ({
                      data: rows.get(userId) || null,
                      error: failure ? new Error('database unavailable') : null,
                    }),
                  };
                },
              };
            },
            async upsert(row, options) {
              calls.push({ method: 'upsert', row, options });
              if (failure) return { error: new Error('private database details') };
              rows.set(row.user_id, { tiktok_username: row.tiktok_username });
              return { error: null };
            },
          };
        },
      };
    },
  };
  const lifecycle = {
    getLiveAccess: async () =>
      auth.status === 'authenticated'
        ? {
            status: 'active',
            user: auth.user,
            account: { userId: auth.user.id, sessionId: 'login', version: 1 },
          }
        : { status: auth.status, user: null, account: null },
  };
  const { load } = createModuleLoader(
    { FormData, process: { env: { APP_URL: 'http://localhost:3000' } } },
    {
      'server-only': {},
      './lifecycle': lifecycle,
      '../../features/live/lifecycle': lifecycle,
      '../../features/live/links-repository': {
        getOrCreateJarLink: async () => ({
          id: '12345678-1234-4234-8234-123456789abc',
          key: 'a'.repeat(64),
          session: null,
        }),
      },
      '../auth/server': authModule,
      '../../features/auth/server': authModule,
      'next/cache': {
        revalidatePath: (path) => calls.push({ method: 'revalidate', path }),
      },
      'next/navigation': {
        redirect(target) {
          const error = new Error('NEXT_REDIRECT');
          error.target = target;
          throw error;
        },
      },
    },
  );
  const repository = load(root + 'settings-repository.ts');
  const { saveLiveSettings } = load(root + 'settings-actions.ts');
  async function save(username, extra = {}) {
    const form = new FormData();
    form.set('username', username);
    for (const [key, value] of Object.entries(extra)) form.set(key, value);
    return saveLiveSettings({ status: 'idle', message: '' }, form);
  }
  return {
    load,
    calls,
    rows,
    repository,
    save,
    setAuth: (value) => {
      auth = value;
    },
    fail: () => {
      failure = true;
    },
  };
}

test('Live settings: normaliza el usuario, permite quitarlo y rechaza URLs o archivos', () => {
  const { load } = createModuleLoader();
  const { normalizeTikTokUsername } = load(root + 'settings.ts');
  assert.equal(normalizeTikTokUsername('  @jair.test_22  '), 'jair.test_22');
  assert.equal(normalizeTikTokUsername('   '), '');
  assert.equal(normalizeTikTokUsername('a'.repeat(32)), 'a'.repeat(32));
  for (const value of [
    null,
    {},
    12,
    'a'.repeat(33),
    '@@jair',
    '@',
    'https://tiktok.com/@jair',
    'jair test',
    '<script>',
  ]) {
    assert.equal(normalizeTikTokUsername(value), null);
  }
});

test('Live settings: guarda por identidad verificada, recupera al volver y no acepta otro propietario', async () => {
  const context = setup();
  const { save, repository, setAuth, calls } = context;
  assert.equal((await repository.getLiveSettings('account-a')).username, '');
  assert.equal((await save(' @jair ', { user_id: 'account-b' })).status, 'saved');
  assert.equal((await repository.getLiveSettings('account-a')).username, 'jair');
  setAuth({ status: 'anonymous', user: null });
  await assert.rejects(save('overwrite'), (error) => error.target === '/login');
  setAuth({ status: 'authenticated', user: { id: 'account-a' } });
  assert.equal((await repository.getLiveSettings('account-a')).username, 'jair');
  setAuth({ status: 'authenticated', user: { id: 'account-b' } });
  assert.equal((await repository.getLiveSettings('account-b')).username, '');
  await save('other.user');
  assert.equal((await repository.getLiveSettings('account-a')).username, 'jair');
  assert.equal((await repository.getLiveSettings('account-b')).username, 'other.user');
  const write = calls.find((call) => call.method === 'upsert');
  assert.equal(write.row.user_id, 'account-a');
  assert.equal(write.options.onConflict, 'user_id');
  assert.ok(calls.some((call) => call.method === 'client' && call.writeCookies));
  assert.ok(calls.some((call) => call.method === 'revalidate' && call.path === '/live'));
});

test('Live settings: guardar vacio quita el usuario sin borrar la cuenta', async () => {
  const { save, repository, rows } = setup();
  await save('jair');
  assert.equal((await save('')).status, 'saved');
  assert.equal((await repository.getLiveSettings('account-a')).username, '');
  assert.equal(rows.size, 1);
});

test('Live settings: valida antes de escribir y no anuncia exito si falla la base o la sesion', async () => {
  const context = setup();
  assert.equal((await context.save('invalid user')).status, 'error');
  assert.equal(context.calls.filter((call) => call.method === 'upsert').length, 0);
  context.fail();
  const result = await context.save('jair');
  assert.equal(result.status, 'error');
  assert.doesNotMatch(result.message, /private database/);
  assert.equal(context.calls.filter((call) => call.method === 'revalidate').length, 0);
  assert.equal((await context.repository.getLiveSettings('account-a')).ok, false);
  context.setAuth({ status: 'unavailable', user: null });
  const writes = context.calls.filter((call) => call.method === 'upsert').length;
  assert.equal((await context.save('jair')).status, 'error');
  assert.equal(context.calls.filter((call) => call.method === 'upsert').length, writes);
});

test('Live settings: /live entrega el usuario guardado y distingue una caida de una cuenta nueva', async () => {
  const context = setup();
  await context.save('saved.user');
  const { default: Page } = context.load('../src/app/live/page.tsx');
  const page = await Page();
  const children = React.Children.toArray(page.props.children);
  const panel = children.find((child) => child.props?.initialUsername === 'saved.user');
  assert.ok(panel);
  assert.equal(panel.key.includes('account-a'), true);
  context.fail();
  const failed = await Page();
  const html = renderToStaticMarkup(failed);
  assert.match(html, /No pudimos cargar/);
  assert.match(html, /Volver a cargar/);
  assert.doesNotMatch(html, /name="username"/);
});

test('Live settings: el formulario guarda sin conectar y permite guardar con el backend apagado', async () => {
  const account = setup();
  let commands = 0;
  const { saveLiveSettings } = account.load(root + 'settings-actions.ts');
  const { load } = createModuleLoader(
    {},
    {
      react: {
        ...React,
        useRef: (current) => ({ current }),
        useState: (value) => [value, () => {}],
        useActionState: (action, initial) => [
          initial,
          (form) => action(initial, form),
          false,
        ],
      },
      '../settings-actions': { saveLiveSettings },
      '../use-live-session': {
        useLiveSession: () => ({
          connection: 'disconnected',
          status: null,
          pendingCommand: null,
          notice: '',
          error: '',
          jarUrl: null,
          runCommand: () => {
            commands++;
          },
          retryInitialization: () => {},
        }),
      },
    },
  );
  const { LiveConnectionPanel } = load(root + 'components/live-connection-panel.tsx');
  const panel = LiveConnectionPanel({ initialUsername: 'saved.user' });
  function findElement(element, predicate) {
    if (!React.isValidElement(element)) return undefined;
    if (predicate(element)) return element;
    for (const child of React.Children.toArray(element.props.children)) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
  }
  const form = findElement(panel, (child) => child.type === 'form');
  const field = findElement(form, (child) => child.props.name === 'username');
  assert.equal(field.props.value, 'saved.user');
  const html = renderToStaticMarkup(panel);
  assert.match(html, /Guardar usuario/);
  assert.match(html, /Conectar LIVE/);
  const save = findElement(
    panel,
    (child) => child.type === 'button' && child.props.type === 'submit',
  );
  assert.equal(save.props.form, form.props.id);
  assert.equal(save.props.disabled, false);
  const data = new FormData();
  data.set('username', 'saved.user');
  assert.equal((await form.props.action(data)).status, 'saved');
  assert.equal(
    (await account.repository.getLiveSettings('account-a')).username,
    'saved.user',
  );
  assert.equal(commands, 0);
});
