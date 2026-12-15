import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getAuthConfig } from '../auth/config';
import { createServerAuthClient } from '../auth/server';
import {
  defaultFortuneSettings,
  parseFortuneSettings,
} from '../../../public/overlays/fortune-cookie/model.mjs';
import type { FortuneSettings } from '../../../public/overlays/fortune-cookie/model.mjs';

function readSettings(value: unknown): FortuneSettings {
  const settings = parseFortuneSettings(value);
  if (!settings) throw new Error('La configuración guardada no es válida.');
  return settings;
}

export async function getFortuneConfiguration(userId: string) {
  const client = await createServerAuthClient();
  const { data, error } = await client
    .from('live_fortune_settings')
    .select('settings,revision')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return {
    settings: data ? readSettings(data.settings) : defaultFortuneSettings,
    revision: data?.revision ?? 0,
  };
}

export async function getFortuneSettings(userId: string) {
  return (await getFortuneConfiguration(userId)).settings;
}

export async function saveFortuneSettings(userId: string, settings: FortuneSettings) {
  const client = await createServerAuthClient(true);
  // El permiso INSERT existente solo admite user_id; el UPDATE guarda los ajustes.
  const created = await client
    .from('live_fortune_settings')
    .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (created.error) throw created.error;
  const { data, error } = await client
    .from('live_fortune_settings')
    .update({ settings })
    .eq('user_id', userId)
    .select('settings')
    .single();
  if (error) throw error;
  return readSettings(data.settings);
}

export async function resolveFortuneSource(id: string, key: string) {
  const config = getAuthConfig();
  if (!config) throw new Error('Falta configurar Supabase.');
  const client = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (input, init) =>
        fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10_000) }),
    },
  });
  const { data, error } = await client.rpc('fortune_source', { p_id: id, p_key: key });
  if (error) throw error;
  // La RPC histórica también devuelve datos del runtime: no salen de este límite.
  return data
    ? {
        settings: readSettings(data.settings),
        revision: data.revision,
        session: data.session,
        token: data.token,
      }
    : null;
}
