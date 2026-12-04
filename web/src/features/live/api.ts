import type { BrowserSession, LiveCommand } from './protocol';

export function getBackendUrls(hostname: string) {
  const host = hostname === 'localhost' ? 'localhost' : '127.0.0.1';

  return {
    http: `http://${host}:4100`,
    events: `ws://${host}:4100/events`,
  };
}

export function createSessionHeaders(session: BrowserSession) {
  return {
    authorization: `Bearer ${session.controlToken}`,
    'x-session-id': session.id,
  };
}

export function getSessionEventsUrl(hostname: string, session: BrowserSession): string {
  const url = new URL(getBackendUrls(hostname).events);
  url.search = new URLSearchParams({
    session: session.id,
    token: session.viewToken,
  }).toString();
  return url.href;
}

export async function sendLiveCommand(
  session: BrowserSession,
  command: LiveCommand,
  username: string,
  signal: AbortSignal,
): Promise<void> {
  const urls = getBackendUrls(window.location.hostname);
  const body = command === 'connect' ? { username } : {};
  const response = await fetch(`${urls.http}/${command}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...createSessionHeaders(session) },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  });
  const result: unknown = await response.json();

  if (!response.ok) {
    const error = result as { error?: unknown } | null;
    const message =
      typeof error?.error === 'string' ? error.error : 'No se pudo completar la acción.';

    throw new Error(message);
  }
}

export function describeCommandError(error: unknown): string {
  if (error instanceof TypeError) {
    return 'No se encuentra el backend. Inícialo y vuelve a intentar.';
  }

  if (error instanceof Error && error.name === 'TimeoutError') {
    return 'El servidor tardó demasiado. Revisa el estado antes de volver a intentar.';
  }

  return error instanceof Error ? error.message : 'No se pudo completar la acción.';
}
