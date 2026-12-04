import 'server-only';
import { createServerAuthClient } from '../auth/server';

type SettingsResult = { ok: true; username: string } | { ok: false };

export async function getLiveSettings(userId: string): Promise<SettingsResult> {
  try {
    const supabase = await createServerAuthClient();
    const { data, error } = await supabase
      .from('live_settings')
      .select('tiktok_username')
      .eq('user_id', userId)
      .maybeSingle();

    if (error || (data && typeof data.tiktok_username !== 'string')) {
      return { ok: false };
    }

    return { ok: true, username: data?.tiktok_username ?? '' };
  } catch {
    return { ok: false };
  }
}

export async function storeLiveSettings(
  userId: string,
  username: string,
): Promise<boolean> {
  try {
    const supabase = await createServerAuthClient(true);
    const { error } = await supabase
      .from('live_settings')
      .upsert({ user_id: userId, tiktok_username: username }, { onConflict: 'user_id' });

    return !error;
  } catch {
    return false;
  }
}
