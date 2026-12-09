import 'server-only';
import { cache } from 'react';
import { createServerAuthClient, getAuthState } from '../auth/server';
import type { AccountUser } from '../auth/server';
import { controlBackend } from './backend-control';
import type { LiveAccount } from './backend-control';
import { isLinkId } from './links';
import { cancelVoiceSynthesis } from '../chat-voice/synthesis-queue';

type LiveAccess =
  | { status: 'active'; user: AccountUser; account: LiveAccount }
  | {
      status: 'anonymous' | 'unavailable';
      user: null;
      account: null;
    }
  | { status: 'replaced'; user: null; account: LiveAccount | null };

function readAccount(data: Record<string, unknown>): LiveAccount {
  if (
    !isLinkId(data.userId) ||
    (data.sessionId !== null && !isLinkId(data.sessionId)) ||
    !Number.isSafeInteger(data.version) ||
    Number(data.version) < 1
  )
    throw new Error('Respuesta de sesión Live inválida.');
  return {
    userId: data.userId,
    sessionId: data.sessionId as string | null,
    version: Number(data.version),
    previousSessionId: isLinkId(data.previousSessionId) ? data.previousSessionId : null,
  };
}

export async function activateLiveSession() {
  const client = await createServerAuthClient();
  const { data, error } = await client.rpc('activate_live_session');
  if (error || data?.status !== 'active')
    throw new Error('No se pudo activar tu sesión de Live.');
  const account = readAccount(data);
  await controlBackend('activate', account);
  return account;
}

export const getLiveAccess = cache(async (): Promise<LiveAccess> => {
  const auth = await getAuthState();
  if (auth.status !== 'authenticated')
    return {
      status: auth.status === 'unavailable' ? 'unavailable' : 'anonymous',
      user: null,
      account: null,
    };
  try {
    const client = await createServerAuthClient();
    const { data, error } = await client.rpc('live_session_status');
    if (error) throw new Error('No se pudo comprobar la sesión de Live.');
    const account =
      data?.status === 'uninitialized'
        ? await activateLiveSession()
        : data?.status === 'active'
          ? readAccount(data)
          : null;
    if (!account || account.userId !== auth.user.id || !account.sessionId) {
      const previous =
        data?.status === 'replaced' && data?.previousSessionId
          ? readAccount({
              userId: auth.user.id,
              sessionId: null,
              version: data.version,
              previousSessionId: data.previousSessionId,
            })
          : null;
      return { status: 'replaced', user: null, account: previous };
    }
    return { status: 'active', user: auth.user, account };
  } catch {
    return { status: 'unavailable', user: null, account: null };
  }
});

export async function stopLiveSession() {
  const client = await createServerAuthClient(true);
  const { data, error } = await client.rpc('end_live_session');
  if (error) throw new Error('No se pudo cerrar tu sesión de Live.');
  if (['none', 'superseded'].includes(data?.status)) return;
  if (data?.status !== 'inactive') throw new Error('Respuesta de cierre inválida.');
  const account = readAccount(data);
  if (account.previousSessionId) cancelVoiceSynthesis(account.previousSessionId);
  await controlBackend('deactivate', account);
}
