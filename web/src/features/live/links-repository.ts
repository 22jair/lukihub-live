import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getAuthConfig } from '../auth/config';
import { createServerAuthClient } from '../auth/server';
import type { LiveAccount } from './backend-control';
import { parseBrowserSession } from './protocol';
import { isLinkId, isLinkKey } from './links';
import type { JarLink } from './links';
import type { BrowserSession } from './protocol';

const ownerColumns =
  'id,link_token,backend_session_id,backend_control_token,backend_view_token';

type AuthClient = Awaited<ReturnType<typeof createServerAuthClient>>;

function parseOwnedLink(data: Record<string, unknown>): JarLink {
  if (!isLinkId(data.id) || !isLinkKey(data.link_token)) {
    throw new Error('No se pudo leer el enlace de la jarra.');
  }
  const session = parseBrowserSession({
    id: data.backend_session_id,
    controlToken: data.backend_control_token,
    viewToken: data.backend_view_token,
  });
  return { id: data.id, key: data.link_token, session };
}

async function readJarLink(client: AuthClient, userId: string, signal?: AbortSignal) {
  const query = client
    .from('live_overlay_links')
    .select(ownerColumns)
    .eq('user_id', userId)
    .eq('kind', 'gift-jar');
  if (signal) query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  signal?.throwIfAborted();
  if (error) throw new Error('No se pudo leer el enlace de la jarra.');
  return data ? parseOwnedLink(data) : null;
}

async function readOrCreateJarLink(
  client: AuthClient,
  userId: string,
  signal?: AbortSignal,
): Promise<JarLink> {
  const existing = await readJarLink(client, userId, signal);
  if (existing) return existing;

  const insert = client
    .from('live_overlay_links')
    .upsert(
      { user_id: userId, kind: 'gift-jar' },
      { onConflict: 'user_id,kind', ignoreDuplicates: true },
    )
    .select(ownerColumns);
  if (signal) insert.abortSignal(signal);
  const { data, error } = await insert.maybeSingle();
  signal?.throwIfAborted();
  if (error) throw new Error('No se pudo preparar el enlace de la jarra.');
  if (data) return parseOwnedLink(data);

  // Otra pestaña puede haber creado el mismo enlace entre el SELECT y el insert.
  const concurrent = await readJarLink(client, userId, signal);
  if (!concurrent) throw new Error('No se pudo leer el enlace de la jarra.');
  return concurrent;
}

export async function getOrCreateJarLink(userId: string): Promise<JarLink> {
  return readOrCreateJarLink(await createServerAuthClient(), userId);
}

export async function publishLiveRuntime(
  account: Pick<LiveAccount, 'userId' | 'version'>,
  session: BrowserSession,
  signal: AbortSignal,
): Promise<void> {
  const client = await createServerAuthClient(true);
  // El esquema vigente almacena el vínculo LIVE en la fila del enlace de la Jarra.
  const { id, session: bound } = await readOrCreateJarLink(
    client,
    account.userId,
    signal,
  );
  signal.throwIfAborted();
  if (
    bound?.id === session.id &&
    bound.controlToken === session.controlToken &&
    bound.viewToken === session.viewToken
  )
    return;

  const { data, error } = await client
    .rpc('bind_live_runtime', {
      p_link_id: id,
      p_session_id: session.id,
      p_control_token: session.controlToken,
      p_view_token: session.viewToken,
      p_version: account.version,
    })
    .abortSignal(signal);
  signal.throwIfAborted();
  if (error || data !== true) throw new Error('No se pudo publicar la sesión de Live.');
}

export async function resolveJarSource(id: string, key: string) {
  const config = getAuthConfig();
  if (!config) throw new Error('Falta configurar Supabase.');
  // Siempre anonimo: la fuente se autoriza con su clave, sin cookies de Google.
  const client = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { 'x-overlay-key': key },
      fetch: (input, init) =>
        fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10_000) }),
    },
  });
  const { data, error } = await client
    .from('live_overlay_links')
    .select('id,backend_session_id,backend_view_token')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('No se pudo resolver la fuente.');
  if (!data) return null;
  return {
    session: data.backend_session_id as string | null,
    token: data.backend_view_token as string | null,
  };
}
