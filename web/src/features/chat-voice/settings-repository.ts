import 'server-only';
import {
  DEFAULT_AUDIENCE,
  parseAudienceRule,
} from '../../../public/shared/live-audience.mjs';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';
import { createServerAuthClient } from '../auth/server';

const ruleColumns = 'audience,minimum_fan_level,revision';
const defaultSettings = {
  audience: DEFAULT_AUDIENCE,
  minimumFanLevel: null,
  revision: 0,
};

function readSettings(row: Record<string, unknown>) {
  const rule = parseAudienceRule(row.audience, row.minimum_fan_level);
  const revision = row.revision;
  if (
    !rule ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  ) {
    throw new Error('Configuración de audiencia no válida.');
  }
  return { ...rule, revision };
}

export async function getChatVoiceSettings(userId: string) {
  const client = await createServerAuthClient();
  const { data, error } = await client
    .from('live_chat_voice_settings')
    .select(ruleColumns)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ? readSettings(data) : defaultSettings;
}

export async function storeChatVoiceSettings(userId: string, rule: AudienceRule) {
  const client = await createServerAuthClient(true);
  const { data, error } = await client
    .from('live_chat_voice_settings')
    .upsert(
      {
        user_id: userId,
        audience: rule.audience,
        minimum_fan_level: rule.minimumFanLevel,
      },
      { onConflict: 'user_id' },
    )
    .select(ruleColumns)
    .single();
  if (error) throw error;
  return readSettings(data);
}
