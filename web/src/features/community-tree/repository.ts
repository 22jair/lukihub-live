import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getAuthConfig, getAppOrigin } from '../auth/config';
import { createServerAuthClient } from '../auth/server';
import { modTree } from '../catalog/overlays';
import { isLinkId, isLinkKey } from '../live/links';
import { initialTreeSettings, parseTreeSettings, withTreePhotoUrls } from './model';
import type { TreeSettings } from './model';

export const TREE_PHOTO_BUCKET = 'live-tree-photos';
type Client = Awaited<ReturnType<typeof createServerAuthClient>>;

export async function signTreePhotos(client: Client, settings: TreeSettings) {
  const photos = [
    ...new Set(settings.rows.flat().flatMap(({ photo }) => (photo ? [photo] : []))),
  ];
  if (photos.length === 0) return {};

  const { data, error } = await client.storage
    .from(TREE_PHOTO_BUCKET)
    .createSignedUrls(photos, 3600);
  if (error) throw error;
  return Object.fromEntries(
    data.flatMap((image) =>
      image.path && image.signedUrl ? [[image.path, image.signedUrl]] : [],
    ),
  );
}

function readSettings(data: unknown, userId?: string) {
  if (data === null) return initialTreeSettings;
  const settings = parseTreeSettings(data, userId);
  if (!settings) throw new Error('Configuración del árbol inválida.');
  return settings;
}

export async function getTreeEditor(userId: string) {
  const client = await createServerAuthClient();
  const { error: insertError } = await client
    .from('live_tree_settings')
    .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (insertError) throw insertError;
  const { data, error } = await client
    .from('live_tree_settings')
    .select('id,link_token,settings')
    .eq('user_id', userId)
    .single();
  if (error || !isLinkId(data?.id) || !isLinkKey(data?.link_token)) {
    throw new Error('No se pudo preparar el enlace del árbol.');
  }

  const settings = readSettings(data.settings, userId);
  const source = new URL(modTree.source, getAppOrigin());
  source.searchParams.set('tree', data.id);
  source.hash = new URLSearchParams({ key: data.link_token }).toString();
  return {
    settings,
    photoUrls: await signTreePhotos(client, settings),
    sourceUrl: source.href,
  };
}

export async function getSavedTree(client: Client, userId: string) {
  const { data, error } = await client
    .from('live_tree_settings')
    .select('settings')
    .eq('user_id', userId)
    .single();
  if (error) throw error;
  return readSettings(data.settings, userId);
}

export async function saveTreeSettings(
  client: Client,
  userId: string,
  settings: TreeSettings,
) {
  const { error } = await client
    .from('live_tree_settings')
    .update({ settings })
    .eq('user_id', userId)
    .select('id')
    .single();
  if (error) throw error;
}

export async function resolveTreeSource(id: string, key: string) {
  const config = getAuthConfig();
  if (!config) throw new Error('Falta configurar Supabase.');
  const client = createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { 'x-tree-id': id, 'x-tree-key': key },
      fetch: (input, init) =>
        fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10_000) }),
    },
  });

  const { data, error } = await client.rpc('tree_source', {
    source_id: id,
    source_key: key,
  });
  if (error) throw error;
  if (!data) return null;
  const settings = readSettings(data.settings);
  return withTreePhotoUrls(settings, await signTreePhotos(client, settings));
}
