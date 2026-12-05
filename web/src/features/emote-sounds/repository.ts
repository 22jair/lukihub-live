import 'server-only';
import { randomUUID } from 'node:crypto';
import { createServerAuthClient } from '../auth/server';
import { isLinkId, isLinkKey } from '../live/links';
import { AUDIO_BUCKET, MAX_AUDIO_BYTES, getEmoteKey } from './model';
import type { DetectedEmote, SoundRule } from './model';

type Client = Awaited<ReturnType<typeof createServerAuthClient>>;
type EmoteKey = { creatorId: string; emoteId: string };
type RuleFields = Pick<SoundRule, 'volume' | 'cooldown' | 'enabled'> &
  Partial<Pick<SoundRule, 'audience' | 'minimumFanLevel'>>;

export class SoundInputError extends Error {}

export class SoundSourceMigrationRequiredError extends Error {}

export async function getSoundSourceUrl(userId: string, origin: string) {
  const client = await createServerAuthClient();
  const { error: insertError } = await client
    .from('live_overlay_links')
    .upsert(
      { user_id: userId, kind: 'emote-audio' },
      { onConflict: 'user_id,kind', ignoreDuplicates: true },
    );
  if (insertError) {
    if (
      insertError.code === '23514' &&
      insertError.message.includes('live_overlay_links_kind_check')
    ) {
      throw new SoundSourceMigrationRequiredError();
    }
    throw insertError;
  }
  const { data, error } = await client
    .from('live_overlay_links')
    .select('id,link_token')
    .eq('user_id', userId)
    .eq('kind', 'emote-audio')
    .single();
  if (error || !isLinkId(data?.id) || !isLinkKey(data.link_token))
    throw error ?? new Error('Enlace de audio inválido.');
  const url = new URL('/overlays/emote-sounds/index.html', origin);
  url.searchParams.set('overlay', data.id);
  url.searchParams.set('key', data.link_token);
  return url.href;
}

export async function getSoundSettings(
  client: Client,
  userId: string,
  observed: DetectedEmote[],
) {
  const observedIds = [...new Set(observed.map((emote) => emote.id))];
  const [emotes, rules, library, removed] = await Promise.all([
    client
      .from('live_emotes')
      .select('creator_id,emote_id,username,image')
      .eq('user_id', userId)
      .eq('removed', false)
      .order('detected_at', { ascending: false })
      .limit(160),
    client
      .from('live_emote_sounds')
      .select(
        'creator_id,emote_id,audio_path,file_name,volume,cooldown,enabled,audience,minimum_fan_level',
      )
      .eq('user_id', userId),
    client
      .from('live_audio_assets')
      .select('audio_path,file_name')
      .eq('user_id', userId)
      .order('file_name')
      .order('audio_path'),
    observedIds.length
      ? client
          .from('live_emotes')
          .select('creator_id,emote_id')
          .eq('user_id', userId)
          .eq('removed', true)
          .in('emote_id', observedIds)
      : { data: [], error: null },
  ]);
  if (library.error) throw library.error;
  if (emotes.error) throw emotes.error;
  if (rules.error) throw rules.error;
  if (removed.error) throw removed.error;
  const removedKeys = new Set(
    removed.data.map((row) => getEmoteKey(row.creator_id, row.emote_id)),
  );
  const visible = observed.filter(
    (emote) => !removedKeys.has(getEmoteKey(emote.creatorId, emote.id)),
  );
  const detected = new Map<string, DetectedEmote>();
  for (const row of emotes.data) {
    detected.set(getEmoteKey(row.creator_id, row.emote_id), {
      creatorId: row.creator_id,
      id: row.emote_id,
      username: row.username,
      image: row.image,
    });
  }
  const newEmotes = visible.filter(
    (emote) => !detected.has(getEmoteKey(emote.creatorId, emote.id)),
  );
  if (newEmotes.length) {
    const { error } = await client.from('live_emotes').upsert(
      newEmotes.map((emote) => ({
        user_id: userId,
        creator_id: emote.creatorId,
        emote_id: emote.id,
        username: emote.username,
        image: emote.image,
      })),
      { onConflict: 'user_id,creator_id,emote_id', ignoreDuplicates: true },
    );
    if (error) throw error;
  }
  const recent = new Map(
    visible.map((emote) => [getEmoteKey(emote.creatorId, emote.id), emote]),
  );
  for (const [key, emote] of detected) {
    if (!recent.has(key) && !removedKeys.has(key)) recent.set(key, emote);
  }
  const soundRules = rules.data
    .filter((row) => !removedKeys.has(getEmoteKey(row.creator_id, row.emote_id)))
    .map((row): SoundRule => ({
      creatorId: row.creator_id,
      emoteId: row.emote_id,
      fileName: row.file_name,
      path: row.audio_path,
      volume: row.volume,
      cooldown: row.cooldown,
      enabled: row.enabled,
      audience: row.audience,
      minimumFanLevel: row.minimum_fan_level,
    }));
  return {
    emotes: [...recent.values()],
    rules: soundRules,
    assets: library.data.map((row) => ({
      path: row.audio_path,
      fileName: row.file_name,
    })),
  };
}

async function validateMp3(file: File) {
  if (file.size > MAX_AUDIO_BYTES || !file.name.toLowerCase().endsWith('.mp3'))
    throw new SoundInputError('Selecciona un MP3 de hasta 2 MB.');
  const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  const hasTag = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const hasFrame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  if (bytes.length < 3 || (!hasTag && !hasFrame))
    throw new SoundInputError('El archivo no parece un MP3.');
}

function ruleQuery(client: Client, userId: string, key: EmoteKey) {
  return client
    .from('live_emote_sounds')
    .select('audio_path,file_name')
    .eq('user_id', userId)
    .eq('creator_id', key.creatorId)
    .eq('emote_id', key.emoteId)
    .maybeSingle();
}

export async function uploadSound(client: Client, userId: string, file: File) {
  await validateMp3(file);
  const path = `${userId}/${randomUUID()}.mp3`;
  const bucket = client.storage.from(AUDIO_BUCKET);
  const { error: uploadError } = await bucket.upload(
    path,
    file.slice(0, file.size, 'audio/mpeg'),
  );
  if (uploadError) throw uploadError;
  const { error } = await client.from('live_audio_assets').insert({
    user_id: userId,
    audio_path: path,
    file_name: file.name.slice(0, 128),
  });
  if (error) {
    // Only remove after a definite database rejection, never after a lost response.
    if (/^[0-9A-Z]{5}$/.test(error.code)) await bucket.remove([path]);
    throw error;
  }
}

export async function saveSoundRule(
  client: Client,
  userId: string,
  key: EmoteKey,
  fields: RuleFields,
  path: string,
) {
  const { data: asset, error: readError } = await client
    .from('live_audio_assets')
    .select('file_name')
    .eq('user_id', userId)
    .eq('audio_path', path)
    .maybeSingle();
  if (readError) throw readError;
  if (!asset) throw new SoundInputError('Selecciona un audio de tu biblioteca.');
  const { error } = await client.rpc('save_live_emote_sound', {
    p_creator_id: key.creatorId,
    p_emote_id: key.emoteId,
    p_audio_path: path,
    p_file_name: asset.file_name,
    p_volume: fields.volume,
    p_cooldown: fields.cooldown,
    p_enabled: fields.enabled,
    ...(fields.audience && {
      p_audience: fields.audience,
      p_minimum_fan_level: fields.minimumFanLevel,
    }),
  });
  if (
    error?.code === '23514' &&
    error.message === 'El sticker fue quitado de Mis stickers.'
  )
    throw new SoundInputError(error.message);
  if (error) throw error;
}

export async function removeEmote(client: Client, key: EmoteKey) {
  if (key.emoteId === 'demo')
    throw new SoundInputError('El sticker de prueba se conserva.');
  const { error } = await client.rpc('remove_live_emote', {
    p_creator_id: key.creatorId,
    p_emote_id: key.emoteId,
  });
  if (error) throw error;
}

export async function removeEmotes(client: Client, keys: EmoteKey[]) {
  const { error } = await client.rpc('remove_live_emotes', { p_emotes: keys });
  if (error) throw error;
}

export async function deleteSoundRule(client: Client, userId: string, key: EmoteKey) {
  const { error } = await client
    .from('live_emote_sounds')
    .delete()
    .eq('user_id', userId)
    .eq('creator_id', key.creatorId)
    .eq('emote_id', key.emoteId);
  if (error) throw error;
}

export async function previewAsset(client: Client, userId: string, path: string) {
  if (!path.startsWith(userId + '/'))
    throw new SoundInputError('Selecciona un audio de tu biblioteca.');
  const signed = await client.storage.from(AUDIO_BUCKET).createSignedUrl(path, 45);
  if (signed.error) throw signed.error;
  return signed.data.signedUrl;
}

export async function previewSoundRule(client: Client, userId: string, key: EmoteKey) {
  const { data, error } = await ruleQuery(client, userId, key);
  if (error) throw error;
  if (!data) throw new SoundInputError('Guarda el audio antes de probarlo.');
  const signed = await client.storage
    .from(AUDIO_BUCKET)
    .createSignedUrl(data.audio_path, 45);
  if (signed.error) throw signed.error;
  return signed.data.signedUrl;
}
