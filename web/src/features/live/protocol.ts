const liveStates = ['disconnected', 'connecting', 'connected', 'ended', 'error'] as const;

export type LiveState = (typeof liveStates)[number];
export type BackendConnection = 'connecting' | 'connected' | 'disconnected';
export type LiveCommand = 'connect' | 'disconnect' | 'simulate' | 'clear';

export interface ViewSession {
  id: string;
  viewToken: string;
}

export interface ChatVoiceSession {
  id: string;
  chatToken: string;
}

const sessionIdPattern = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sessionTokenPattern = /^[a-f0-9]{64}$/;

export interface BrowserSession extends ViewSession {
  controlToken: string;
}

export class LiveSessionChangedError extends Error {}

export function parseViewSession(value: unknown): ViewSession | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as Record<string, unknown>;
  if (
    typeof data.id !== 'string' ||
    !sessionIdPattern.test(data.id) ||
    typeof data.viewToken !== 'string' ||
    !sessionTokenPattern.test(data.viewToken)
  )
    return null;
  return { id: data.id, viewToken: data.viewToken };
}

export function parseChatVoiceSession(value: unknown): ChatVoiceSession | null {
  if (!value || typeof value !== 'object') return null;
  const { id, chatToken } = value as Record<string, unknown>;
  if (
    typeof id !== 'string' ||
    !sessionIdPattern.test(id) ||
    typeof chatToken !== 'string' ||
    !sessionTokenPattern.test(chatToken)
  )
    return null;
  return { id, chatToken };
}

export function parseBrowserSession(value: unknown): BrowserSession | null {
  if (!value || typeof value !== 'object') return null;
  const session = value as Record<string, unknown>;
  const validId = typeof session.id === 'string' && sessionIdPattern.test(session.id);
  const validToken = (token: unknown): token is string =>
    typeof token === 'string' && sessionTokenPattern.test(token);
  if (!validId || !validToken(session.controlToken) || !validToken(session.viewToken))
    return null;
  return {
    id: session.id as string,
    controlToken: session.controlToken,
    viewToken: session.viewToken,
  };
}

export interface LiveStatus {
  type: 'status';
  state: LiveState;
  username: string;
}

const statusLabels: Record<LiveState, string> = {
  disconnected: 'Sin conexión con TikTok.',
  connecting: 'Conectando con TikTok.',
  connected: 'Conectado',
  ended: 'El live terminó.',
  error: 'La conexión con TikTok necesita atención.',
};

export function parseLiveStatus(value: unknown): LiveStatus | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const event = value as Record<string, unknown>;

  if (
    event.type !== 'status' ||
    typeof event.username !== 'string' ||
    !liveStates.some((state) => state === event.state)
  ) {
    return null;
  }

  return { type: 'status', state: event.state as LiveState, username: event.username };
}

export function describeLiveStatus(
  connection: BackendConnection,
  status: LiveStatus | null,
): string {
  if (connection === 'disconnected') {
    return 'Backend desconectado. Esperando para volver a conectar.';
  }

  if (connection === 'connecting' || !status) {
    return 'Buscando el servidor de eventos.';
  }

  const username = status.username ? ` · @${status.username}` : '';
  return statusLabels[status.state] + username;
}
