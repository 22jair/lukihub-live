const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { NextRequest } = require('next/server');
const { createModuleLoader } = require('./load-typescript.cjs');

const authRoot = '../src/features/auth/';
const environment = {
  APP_URL: 'http://localhost:3000',
  NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
};

function createAuthEnvironment(options = {}) {
  const cookieValues = new Map();
  const calls = [];
  let currentUser = options.user || null;
  let userError = options.userError || null;
  const cookieStore = {
    getAll: () => [...cookieValues].map(([name, value]) => ({ name, value })),
    set(name, value, cookieOptions) {
      if (cookieOptions?.maxAge === 0) cookieValues.delete(name);
      else cookieValues.set(name, value);
    },
  };
  const auth = {
    async getUser() {
      calls.push({ method: 'getUser' });
      return { data: { user: currentUser }, error: userError };
    },
    async getClaims() {
      return { data: null, error: null };
    },
    async signInWithOAuth(input) {
      calls.push({ method: 'signInWithOAuth', input });
      return {
        data: { url: 'https://example.supabase.co/auth/v1/authorize?provider=google' },
        error: null,
      };
    },
    async exchangeCodeForSession(code) {
      calls.push({ method: 'exchangeCodeForSession', code });
      if (code === 'valid-code' && !currentUser) currentUser = user;
      return {
        data: {},
        error: code === 'valid-code' ? null : new Error('Codigo invalido'),
      };
    },
    async signOut(input) {
      calls.push({ method: 'signOut', input });
      return { error: options.signOutError || null };
    },
  };
  const modules = {
    'server-only': {},
    '../live/lifecycle': {
      stopLiveSession: async () => {
        calls.push({ method: 'stopLiveSession' });
        if (options.stopError) throw options.stopError;
      },
      getLiveAccess: async () =>
        currentUser
          ? {
              status: 'active',
              user: { ...currentUser, displayName: 'Jair' },
              account: { userId: currentUser.id, sessionId: 'login', version: 1 },
            }
          : { status: 'anonymous', user: null, account: null },
    },
    '../../../features/live/lifecycle': {
      activateLiveSession: async () => {
        calls.push({ method: 'activateLiveSession' });
      },
    },
    'next/headers': { cookies: async () => cookieStore },
    'next/navigation': {
      redirect(target) {
        const error = new Error('NEXT_REDIRECT');
        error.target = target;
        throw error;
      },
    },
    '@supabase/ssr': {
      createServerClient(url, key, clientOptions) {
        calls.push({ method: 'createServerClient', url, key, options: clientOptions });
        return { auth };
      },
    },
  };
  const loader = createModuleLoader(
    { process: { env: { ...environment, ...options.env } }, fetch, Headers, Response },
    modules,
  );

  return {
    ...loader,
    auth,
    calls,
    cookieValues,
    setUser(user, error = null) {
      currentUser = user;
      userError = error;
    },
  };
}

const user = {
  id: 'google-account-id',
  email: '22jair27@gmail.com',
  user_metadata: { full_name: 'Jair', role: 'admin' },
};

test('Auth: el SDK real genera PKCE y conserva su verificador en una cookie HttpOnly', async () => {
  const written = [];
  const { load } = createModuleLoader(
    {
      process: { env: environment },
      fetch() {
        throw new Error('El inicio de OAuth no debe necesitar llamadas HTTP.');
      },
    },
    { 'server-only': {} },
  );
  const { createAuthClient } = load(authRoot + 'supabase.ts');
  const client = createAuthClient({
    getAll: () => [],
    setAll(cookies) {
      written.push(...cookies);
    },
  });
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: 'http://localhost:3000/auth/callback',
      skipBrowserRedirect: true,
    },
  });
  assert.equal(error, null);
  const target = new URL(data.url);
  assert.equal(target.origin, 'https://example.supabase.co');
  assert.equal(target.searchParams.get('provider'), 'google');
  assert.equal(
    target.searchParams.get('redirect_to'),
    'http://localhost:3000/auth/callback',
  );
  assert.ok(target.searchParams.get('code_challenge'));
  assert.equal(target.searchParams.get('code_challenge_method').toLowerCase(), 's256');
  const verifier = written.find((cookie) => cookie.name.includes('code-verifier'));
  assert.ok(verifier);
  assert.equal(verifier.options.httpOnly, true);
  assert.equal(verifier.options.sameSite, 'lax');
  assert.equal(verifier.options.path, '/');
});

test('Auth: valida origenes y evita usar una clave privada en la web', () => {
  const valid = createAuthEnvironment();
  const { getAuthConfig } = valid.load(authRoot + 'config.ts');
  assert.equal(getAuthConfig().origin, 'http://localhost:3000');

  for (const origin of [
    'https://example.test/ruta',
    'https://user:password@example.test',
    'https://example.test?next=evil',
    'http://example.test',
    'javascript:alert(1)',
  ]) {
    const invalid = createAuthEnvironment({ env: { APP_URL: origin } });
    assert.throws(() => invalid.load(authRoot + 'config.ts').getAuthConfig());
  }

  const privateKey = createAuthEnvironment({
    env: { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_example' },
  });
  assert.throws(
    () => privateKey.load(authRoot + 'config.ts').getAuthConfig(),
    /publishable/,
  );
});

test('Auth: valida al usuario con Supabase y no comparte clientes entre solicitudes', async () => {
  const context = createAuthEnvironment({ user });
  const { getAuthState } = context.load(authRoot + 'server.ts');
  const first = await getAuthState();
  assert.equal(first.status, 'authenticated');
  assert.equal(first.user.id, user.id);
  assert.equal(first.user.displayName, 'Jair');
  assert.equal(first.user.role, undefined);

  context.setUser({ ...user, id: 'another-account', email: 'giftwalllive@gmail.com' });
  const second = await getAuthState();
  assert.equal(second.user.id, 'another-account');
  const clients = context.calls.filter((call) => call.method === 'createServerClient');
  assert.equal(clients.length, 2);
  assert.notEqual(clients[0].options, clients[1].options);
  assert.equal(clients[0].options.cookieOptions.httpOnly, true);
});

test('Auth: restringe el acceso beta a los cuatro correos invitados', async () => {
  const context = createAuthEnvironment({
    user: { ...user, email: 'OTHER@example.test' },
  });
  const { getAuthState } = context.load(authRoot + 'server.ts');
  assert.equal((await getAuthState()).status, 'anonymous');
  for (const email of [
    'arimele230702@gmail.com',
    'giftwalllive@gmail.com',
    'main.lukihub@gmail.com',
    '22jair27@gmail.com',
  ]) {
    context.setUser({ ...user, email: email.toUpperCase() });
    assert.equal((await getAuthState()).status, 'authenticated');
  }
});

test('Auth: el callback rechaza cuentas fuera de beta antes de activar Live', async () => {
  const context = createAuthEnvironment({
    user: { ...user, email: 'other@example.test' },
  });
  const { GET } = context.load('../src/app/auth/callback/route.ts');
  const response = await GET(
    new NextRequest('http://localhost:3000/auth/callback?code=valid-code'),
  );
  assert.equal(
    response.headers.get('location'),
    'http://localhost:3000/login?error=beta',
  );
  assert.equal(
    context.calls.filter((call) => call.method === 'activateLiveSession').length,
    0,
  );
  assert.equal(context.calls.filter((call) => call.method === 'signOut').length, 1);
});

test('Auth: distingue ausencia de sesion y caida del proveedor sin borrar cookies', async () => {
  const context = createAuthEnvironment({
    userError: { name: 'AuthSessionMissingError', status: 400 },
  });
  const { getAuthState } = context.load(authRoot + 'server.ts');
  assert.equal((await getAuthState()).status, 'anonymous');
  context.cookieValues.set('session', 'retained-value');
  context.setUser(null, { name: 'AuthRetryableFetchError', status: 0 });
  assert.equal((await getAuthState()).status, 'unavailable');
  assert.equal(context.cookieValues.get('session'), 'retained-value');
});

test('Auth: Google usa el callback del entorno y no intercepta la redireccion de Next', async () => {
  const context = createAuthEnvironment({
    env: { APP_URL: 'https://live.example.test' },
  });
  const { signInWithGoogle } = context.load(authRoot + 'actions.ts');
  await assert.rejects(signInWithGoogle(), (error) => {
    assert.equal(
      error.target,
      'https://example.supabase.co/auth/v1/authorize?provider=google',
    );
    return true;
  });
  const request = context.calls.find((call) => call.method === 'signInWithOAuth');
  assert.equal(request.input.provider, 'google');
  assert.equal(
    request.input.options.redirectTo,
    'https://live.example.test/auth/callback',
  );
  assert.equal(request.input.options.skipBrowserRedirect, true);
});

test('Auth: callback exige un codigo valido e ignora destinos externos', async () => {
  const context = createAuthEnvironment();
  const { GET } = context.load('../src/app/auth/callback/route.ts');

  for (const query of [
    '',
    '?code=invalid-code',
    '?error=access_denied&code=valid-code',
  ]) {
    const response = await GET(
      new NextRequest('http://localhost:3000/auth/callback' + query),
    );
    assert.equal(
      response.headers.get('location'),
      'http://localhost:3000/login?error=callback',
    );
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  }

  const response = await GET(
    new NextRequest(
      'http://localhost:3000/auth/callback?code=valid-code&next=https://evil.example',
    ),
  );
  assert.equal(response.headers.get('location'), 'http://localhost:3000/panel');
  assert.equal(response.status, 303);
  assert.equal(
    context.calls.filter((call) => call.method === 'activateLiveSession').length,
    1,
  );
});

test('Auth: conserva el destino del estudio tras entrar con Google', async () => {
  const context = createAuthEnvironment();
  const path = '/panel/overlays/jarra';
  const { signInWithGoogle } = context.load(authRoot + 'actions.ts');
  const { GET } = context.load('../src/app/auth/callback/route.ts');
  const { STUDIO_DESTINATION_COOKIE: key } = context.load(
    authRoot + 'studio-destination-cookie.ts',
  );
  const form = new FormData();
  form.set('next', path);
  await assert.rejects(signInWithGoogle(form), (error) =>
    error.target.includes('provider=google'),
  );
  assert.equal(context.cookieValues.get(key), path);
  const response = await GET(
    new NextRequest('http://localhost:3000/auth/callback?code=valid-code', {
      headers: { cookie: key + '=' + encodeURIComponent(path) },
    }),
  );
  assert.equal(response.headers.get('location'), 'http://localhost:3000' + path);
  assert.equal(response.cookies.get(key).maxAge, 0);

  form.set('next', '//evil.example');
  await assert.rejects(signInWithGoogle(form), (error) =>
    error.target.includes('provider=google'),
  );
  assert.equal(context.cookieValues.get(key), '/panel');
});

test('Auth: logout cierra la sesion actual y comunica fallos del proveedor', async () => {
  for (const failed of [false, true]) {
    const context = createAuthEnvironment({
      signOutError: failed ? new Error('offline') : null,
    });
    const { signOut } = context.load(authRoot + 'actions.ts');
    await assert.rejects(signOut(), (error) => {
      assert.equal(
        error.target,
        failed ? '/login?error=signout' : '/login?state=signed-out',
      );
      return true;
    });
    assert.equal(
      context.calls.find((call) => call.method === 'signOut').input.scope,
      'local',
    );
    assert.ok(
      context.calls.findIndex((call) => call.method === 'stopLiveSession') <
        context.calls.findIndex((call) => call.method === 'signOut'),
    );
  }
});

test('Auth: un fallo al detener TikTok conserva la sesion para reintentar el cierre', async () => {
  const context = createAuthEnvironment({
    stopError: new Error('Backend no disponible'),
  });
  const { signOut } = context.load(authRoot + 'actions.ts');
  await assert.rejects(signOut(), (error) => error.target === '/login?error=signout');
  assert.equal(
    context.calls.some((call) => call.method === 'signOut'),
    false,
  );
});

test('Auth: proxy conserva cookies y cabeceras al renovar mas de una vez', async () => {
  const context = createAuthEnvironment();
  context.auth.getClaims = async () => {
    const client = context.calls.find((call) => call.method === 'createServerClient');
    client.options.cookies.setAll(
      [{ name: 'access', value: 'new-access', options: { httpOnly: true, path: '/' } }],
      { Pragma: 'no-cache', Expires: '0' },
    );
    client.options.cookies.setAll(
      [{ name: 'refresh', value: 'new-refresh', options: { httpOnly: true, path: '/' } }],
      {},
    );
    return { data: {}, error: null };
  };
  const { updateAuthSession } = context.load(authRoot + 'proxy.ts');
  const request = new NextRequest('http://localhost:3000/live');
  const response = await updateAuthSession(request);
  assert.equal(request.cookies.get('access').value, 'new-access');
  assert.equal(response.cookies.get('access').value, 'new-access');
  assert.equal(response.cookies.get('refresh').value, 'new-refresh');
  assert.equal(response.cookies.get('access').httpOnly, true);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('pragma'), 'no-cache');
  assert.equal(response.headers.get('expires'), '0');
});

test('Auth: el inicio usa el host canonico antes de navegar al login con RSC', async () => {
  const context = createAuthEnvironment();
  const { updateAuthSession } = context.load(authRoot + 'proxy.ts');
  for (const path of [
    '/',
    '/?category=christmas',
    '/login',
    '/live',
    '/auth/callback?code=test-code',
  ]) {
    const response = await updateAuthSession(
      new NextRequest('http://127.0.0.1:3000' + path, {
        headers: { host: '127.0.0.1:3000' },
      }),
    );
    assert.equal(response.status, 307);
    assert.equal(response.headers.get('location'), 'http://localhost:3000' + path);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
  }
  assert.equal(context.calls.length, 0);

  for (const path of ['/', '/login?_rsc=test', '/live?_rsc=test']) {
    const response = await updateAuthSession(
      new NextRequest('http://localhost:3000' + path, {
        headers: { host: 'localhost:3000', rsc: '1' },
      }),
    );
    assert.equal(response.headers.get('location'), null);
    assert.equal(response.headers.get('x-middleware-next'), '1');
  }
});

test('Auth: el panel exige sesion y la cabecera muestra solo la identidad verificada', async () => {
  const context = createAuthEnvironment();
  const { default: StudioPage } = context.load('../src/app/panel/page.tsx');
  await assert.rejects(StudioPage(), (error) => error.target === '/login');

  context.setUser({ ...user, user_metadata: { full_name: '<script>nombre</script>' } });
  const { AccountMenu } = context.load(authRoot + 'components/account-menu.tsx');
  const html = renderToStaticMarkup(await AccountMenu());
  assert.match(html, /22jair27@gmail.com/);
  assert.match(html, /Cerrar sesión/);
  assert.doesNotMatch(html, /<script>nombre/);
  assert.match(html, /&lt;script&gt;/);

  const page = await StudioPage();
  assert.ok(React.isValidElement(page));
});
