import { parseBrowserSession } from './protocol';
import type { BrowserSession } from './protocol';

export async function getAccountSession(signal: AbortSignal): Promise<BrowserSession> {
  const response = await fetch('/api/live/session', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  const result: unknown = await response.json();
  signal.throwIfAborted();
  if (!response.ok) {
    const message = (result as { error?: unknown } | null)?.error;
    throw new Error(
      typeof message === 'string' ? message : 'No se pudo preparar la jarra.',
    );
  }
  const session = parseBrowserSession(result);
  if (!session) throw new Error('El servidor devolvió una sesión no válida.');
  return session;
}
