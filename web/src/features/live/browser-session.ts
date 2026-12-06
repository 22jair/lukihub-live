import { LiveSessionChangedError, parseViewSession } from './protocol';
import type { ViewSession } from './protocol';

export async function getAccountSession(signal: AbortSignal): Promise<ViewSession> {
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
    if ((result as { code?: string })?.code === 'LIVE_SESSION_REPLACED')
      throw new LiveSessionChangedError(
        'Tu sesión de Live cambió. Inicia sesión nuevamente.',
      );
    const message = (result as { error?: unknown } | null)?.error;
    throw new Error(
      typeof message === 'string' ? message : 'No se pudo preparar la sesión de Live.',
    );
  }
  const session = parseViewSession(result);
  if (!session) throw new Error('El servidor devolvió una sesión no válida.');
  return session;
}
