import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getAuthConfig } from '../auth/config';
import { createServerAuthClient } from '../auth/server';
import { parseBrowserSession } from './protocol';
import { isLinkId, isLinkKey } from './links';
import type { JarLink } from './links';
import type { BrowserSession } from './protocol';

const ownerColumns =
  'id,link_token,backend_session_id,backend_control_token,backend_view_token';

function parseOwnedLink(data: Record<string, unknown> | null): JarLink {
  if (!data || !isLinkId(data.id) || !isLinkKey(data.link_token)) {
    throw new Error('No se pudo leer el enlace de la jarra.');
  }
  const session = parseBrowserSession({
    id: data.backend_session_id,
    controlToken: data.backend_control_token,
    viewToken: data.backend_view_token,
  });
  return { id: data.id, key: data.link_token, session };
}

export async function getOrCreateJarLink(userId: string): Promise<JarLink> {
  const client = await createServerAuthClient();
  const { error: insertError } = await client
    .from('live_overlay_links')
    .upsert(
      { user_id: userId, kind: 'gift-jar' },
      { onConflict: 'user_id,kind', ignoreDuplicates: true },
    );
  if (insertError) throw new Error('No se pudo preparar el enlace de la jarra.');

  const { data, error } = await client
    .from('live_overlay_links')
    .select(ownerColumns)
    .eq('user_id', userId)
    .eq('kind', 'gift-jar')
    .single();
  if (error) throw new Error('No se pudo leer el enlace de la jarra.');
  return parseOwnedLink(data);
}

export async function bindJarSession(
  link: JarLink,
  session: BrowserSession,
): Promise<boolean> {
  const client = await createServerAuthClient(true);
  let query = client
    .from('live_overlay_links')
    .update({
      backend_session_id: session.id,
      backend_control_token: session.controlToken,
      backend_view_token: session.viewToken,
    })
    .eq('id', link.id);
  // Comparacion atomica: dos pestanas no pueden publicar dos sesiones ganadoras.
  query = link.session
    ? query.eq('backend_session_id', link.session.id)
    : query.is('backend_session_id', null);
  const { data, error } = await query.select('id').maybeSingle();
  if (error) throw new Error('No se pudo actualizar la sesión de la jarra.');
  return Boolean(data);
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
