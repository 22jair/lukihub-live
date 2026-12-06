import 'server-only';
import { controlBackend } from './backend-control';
import type { LiveAccount } from './backend-control';
import { parseBrowserSession } from './protocol';
import type { BrowserSession } from './protocol';
import { publishLiveRuntime } from './links-repository';

export async function ensureLiveRuntime(
  account: LiveAccount,
  signal: AbortSignal,
): Promise<BrowserSession> {
  signal.throwIfAborted();
  const session = parseBrowserSession(
    await controlBackend('session', account, undefined, signal),
  );
  if (!session) throw new Error('El backend devolvió una sesión inválida.');
  signal.throwIfAborted();
  await publishLiveRuntime(account, session, signal);
  return session;
}
