import 'server-only';
import { controlBackend } from './backend-control';
import type { LiveAccount } from './backend-control';
import { parseBrowserSession } from './protocol';
import type { BrowserSession } from './protocol';
import { bindJarSession, getOrCreateJarLink } from './links-repository';

export async function ensureJarRuntime(
  account: LiveAccount,
  signal: AbortSignal,
): Promise<BrowserSession> {
  const link = await getOrCreateJarLink(account.userId);
  const session = parseBrowserSession(
    await controlBackend('session', account, undefined, signal),
  );
  if (!session) throw new Error('El backend devolvió una sesión inválida.');
  signal.throwIfAborted();
  if (!(await bindJarSession(link, session, account.version)))
    throw new Error('No se pudo publicar la sesión de la jarra.');
  return session;
}
