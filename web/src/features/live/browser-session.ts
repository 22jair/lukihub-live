import { GIFT_JAR_ROUTE } from '../catalog/overlays';
import { createSessionHeaders, getBackendUrls } from './api';
import type { BrowserSession } from './protocol';

const STORAGE_KEY = 'lukihub-live.session.v1';

export function parseBrowserSession(value: unknown): BrowserSession | null {
  if (!value || typeof value !== 'object') {
    return null;
  }

  const session = value as Record<string, unknown>;
  const validId = typeof session.id === 'string' && /^[a-f0-9-]{36}$/.test(session.id);
  const validToken = (token: unknown) =>
    typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);

  if (!validId || !validToken(session.controlToken) || !validToken(session.viewToken)) {
    return null;
  }

  return {
    id: session.id as string,
    controlToken: session.controlToken as string,
    viewToken: session.viewToken as string,
  };
}

function readSavedSession(): BrowserSession | null {
  try {
    return parseBrowserSession(
      JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) || 'null'),
    );
  } catch {
    return null;
  }
}

function saveSession(session: BrowserSession) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // El panel funciona en memoria si el navegador bloquea el almacenamiento.
  }
}

export async function getOrCreateBrowserSession(
  signal: AbortSignal,
): Promise<BrowserSession> {
  const urls = getBackendUrls(window.location.hostname);
  const options = { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) };
  const saved = readSavedSession();

  if (saved) {
    const response = await fetch(`${urls.http}/status`, {
      ...options,
      headers: createSessionHeaders(saved),
    });

    if (response.ok) {
      return saved;
    }

    if (response.status !== 401) {
      throw new Error('No se pudo recuperar la sesion. Vuelve a intentar.');
    }
  }

  const response = await fetch(`${urls.http}/sessions`, {
    ...options,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const result: unknown = await response.json();

  if (!response.ok) {
    const error = result as { error?: unknown } | null;
    throw new Error(
      typeof error?.error === 'string' ? error.error : 'No se pudo crear la sesion.',
    );
  }

  const session = parseBrowserSession(result);

  if (!session) {
    throw new Error('El servidor devolvio una sesion no valida.');
  }

  if (!signal.aborted) {
    saveSession(session);
  }
  return session;
}

export function createJarUrl(session: BrowserSession, origin: string): string {
  const url = new URL(GIFT_JAR_ROUTE, origin);
  // La fuente externa recibe una URL completa, sin depender de que conserve el fragmento.
  url.searchParams.set('session', session.id);
  url.searchParams.set('token', session.viewToken);
  return url.href;
}
