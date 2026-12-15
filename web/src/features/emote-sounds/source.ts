import 'server-only';
import { createHmac } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { getAuthConfig } from '../auth/config';
import { isLinkId, isLinkKey } from '../live/links';
import { AUDIO_BUCKET } from './model';

function sourceClient(key: string, id: string) {
  const config = getAuthConfig();
  if (!config) throw new Error('Falta configurar Supabase.');
  return createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { 'x-overlay-key': key, 'x-overlay-id': id },
      fetch: (input, init) =>
        fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(10_000) }),
    },
  });
}

function createSourceToken(data: { session?: unknown; binding?: unknown }) {
  if (!isLinkId(data.session) || !isLinkKey(data.binding)) return null;
  const secret = process.env.LIVE_CONTROL_SECRET || '';
  if (!/^[a-f0-9]{64}$/.test(secret)) throw new Error('Falta el secreto de control.');
  return createHmac('sha256', secret)
    .update(`audio-source:\n${data.session}\n${data.binding}`)
    .digest('hex');
}

export async function resolveAudioCapability(id: string, key: string) {
  const { data, error } = await sourceClient(key, id).rpc('emote_audio_capability', {
    p_id: id,
    p_key: key,
  });
  if (error) throw error;
  if (!data) return null;
  const token = createSourceToken(data);
  return token
    ? { session: data.session as string, token }
    : { session: null, token: null };
}

export async function resolveAudioSource(id: string, key: string) {
  const { data, error } = await sourceClient(key, id).rpc('emote_audio_source', {
    p_id: id,
    p_key: key,
  });
  if (error) throw error;
  if (!data) return null;
  const token = createSourceToken(data);
  return token
    ? {
        session: data.session as string,
        token,
        rules: data.rules,
        giftRules: data.giftRules ?? [],
      }
    : { session: null, token: null, rules: [], giftRules: [] };
}

export async function signSourceClip(id: string, key: string, path: string) {
  const { data, error } = await sourceClient(key, id)
    .storage.from(AUDIO_BUCKET)
    .createSignedUrl(path, 45);
  return error ? null : data.signedUrl;
}
