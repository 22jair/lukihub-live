import 'server-only';
import { createSessionHeaders } from './api';
import { parseBrowserSession } from './protocol';
import type { BrowserSession } from './protocol';
import { bindJarSession, getOrCreateJarLink } from './links-repository';

function backendOrigin() {
  const url = new URL(process.env.LIVE_BACKEND_URL || 'http://127.0.0.1:4100');
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('LIVE_BACKEND_URL debe ser el origen del backend.');
  }
  return url.origin;
}

async function backendRequest(
  path: string,
  signal: AbortSignal,
  session?: BrowserSession,
) {
  return fetch(new URL(path, backendOrigin()), {
    method: session ? 'GET' : 'POST',
    headers: session
      ? createSessionHeaders(session)
      : { 'Content-Type': 'application/json' },
    body: session ? undefined : '{}',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    cache: 'no-store',
  });
}

async function isSessionAvailable(session: BrowserSession, signal: AbortSignal) {
  const response = await backendRequest('/status', signal, session);
  await response.body?.cancel();
  if (response.ok) return true;
  if (response.status === 401) return false;
  throw new Error('No se pudo comprobar la sesión.');
}

async function createBackendSession(signal: AbortSignal) {
  const response = await backendRequest('/sessions', signal);
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error('No se pudo crear la sesión.');
  }
  const session = parseBrowserSession(await response.json());
  if (!session) throw new Error('El backend devolvió una sesión inválida.');
  return session;
}

export async function ensureJarRuntime(
  userId: string,
  signal: AbortSignal,
): Promise<BrowserSession> {
  // Los registros se comparten en la base, nunca en una variable global del servidor.
  for (let attempt = 0; attempt < 3; attempt++) {
    const link = await getOrCreateJarLink(userId);
    if (link.session && (await isSessionAvailable(link.session, signal)))
      return link.session;

    const session = await createBackendSession(signal);
    signal.throwIfAborted();
    if (await bindJarSession(link, session)) return session;
    // Una sesion creada que pierde la carrera queda inactiva y caduca por TTL.
  }
  throw new Error('Otra pestaña está preparando la jarra. Vuelve a intentar.');
}
