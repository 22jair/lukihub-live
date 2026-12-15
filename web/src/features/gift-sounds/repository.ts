import 'server-only';
import type { createServerAuthClient } from '../auth/server';
import { SoundInputError } from '../audio-library/model';
import type { GiftSoundRule } from './model';

type Client = Awaited<ReturnType<typeof createServerAuthClient>>;

export async function getGiftSoundRules(
  client: Client,
  userId: string,
): Promise<GiftSoundRule[]> {
  const { data, error } = await client
    .from('live_gift_sounds')
    .select('gift_id,audio_path,volume,cooldown,enabled,audience,minimum_fan_level')
    .eq('user_id', userId)
    .order('gift_id');
  if (error) throw error;
  return data.map((row) => ({
    giftId: row.gift_id,
    path: row.audio_path,
    volume: row.volume,
    cooldown: row.cooldown,
    enabled: row.enabled,
    audience: row.audience,
    minimumFanLevel: row.minimum_fan_level,
  }));
}

export async function getGiftSoundRule(client: Client, userId: string, giftId: string) {
  const { data, error } = await client
    .from('live_gift_sounds')
    .select('audio_path,volume')
    .eq('user_id', userId)
    .eq('gift_id', giftId)
    .maybeSingle();
  if (error) throw error;
  if (!data)
    throw new SoundInputError('Guarda un sonido para este regalo antes de probarlo.');
  return data;
}

export async function saveGiftSoundRule(
  client: Client,
  userId: string,
  rule: GiftSoundRule,
) {
  const { data: asset, error: readError } = await client
    .from('live_audio_assets')
    .select('audio_path')
    .eq('user_id', userId)
    .eq('audio_path', rule.path)
    .maybeSingle();
  if (readError) throw readError;
  if (!asset) throw new SoundInputError('Selecciona un audio de tu biblioteca.');
  const { error } = await client.from('live_gift_sounds').upsert(
    {
      user_id: userId,
      gift_id: rule.giftId,
      audio_path: rule.path,
      volume: rule.volume,
      cooldown: rule.cooldown,
      enabled: rule.enabled,
      audience: rule.audience,
      minimum_fan_level: rule.minimumFanLevel,
    },
    { onConflict: 'user_id,gift_id' },
  );
  if (error) throw error;
}

export async function deleteGiftSoundRule(
  client: Client,
  userId: string,
  giftId: string,
) {
  const { error } = await client
    .from('live_gift_sounds')
    .delete()
    .eq('user_id', userId)
    .eq('gift_id', giftId);
  if (error) throw error;
}
