import 'server-only';
import { createHmac } from 'node:crypto';

export interface LiveAccount {
  userId: string;
  sessionId: string | null;
  version: number;
  previousSessionId?: string | null;
}

export class LiveControlError extends Error {
  constructor(
    public code: 'LIVE_SESSION_REPLACED' | 'LIVE_UNAVAILABLE',
    message: string,
    public status = 503,
  ) {
    super(message);
  }
}

export async function controlBackend(
  action: string,
  account: LiveAccount | null,
  username?: string,
  signal?: AbortSignal,
  payload?: Record<string, unknown>,
) {
  const secret = process.env.LIVE_CONTROL_SECRET || '';
  if (!/^[a-f0-9]{64}$/.test(secret))
    throw new Error('Falta configurar el control privado de Live.');
  const origin = new URL(process.env.LIVE_BACKEND_URL || 'http://127.0.0.1:4100');
  if (
    !['http:', 'https:'].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash
  )
    throw new Error('LIVE_BACKEND_URL no es un origen válido.');
  const body = {
    action,
    account: {
      userId: account?.userId,
      sessionId: account?.sessionId,
      version: account?.version,
    },
    ...(account?.previousSessionId
      ? { previousSessionId: account.previousSessionId }
      : {}),
    ...(username !== undefined ? { username } : {}),
    ...(payload ? { payload } : {}),
  };
  const text = JSON.stringify(body);
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', secret)
    .update(timestamp + '\nPOST /control\n' + text)
    .digest('hex');
  const response = await fetch(new URL('/control', origin), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-live-timestamp': timestamp,
      'x-live-signature': signature,
    },
    body: text,
    cache: 'no-store',
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(60_000)])
      : AbortSignal.timeout(60_000),
  });
  const data = await response.json();
  if (!response.ok) {
    if (data?.code === 'LIVE_SESSION_REPLACED')
      throw new LiveControlError(
        'LIVE_SESSION_REPLACED',
        'Tu sesión de Live cambió. Inicia sesión nuevamente.',
      );
    throw new LiveControlError(
      'LIVE_UNAVAILABLE',
      typeof data?.error === 'string'
        ? data.error
        : 'El backend de Live no está disponible.',
      response.status,
    );
  }
  return data;
}
