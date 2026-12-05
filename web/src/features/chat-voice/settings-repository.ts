import 'server-only';
import {
  DEFAULT_AUDIENCE,
  parseAudienceRule,
} from '../../../public/shared/live-audience.mjs';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';
import { createServerAuthClient } from '../auth/server';

const ruleColumns =
  'audience,minimum_fan_level,pj_audience,pj_minimum_fan_level,revision';
const defaultSettings = {
  audience: DEFAULT_AUDIENCE,
  minimumFanLevel: null,
  pjAudience: DEFAULT_AUDIENCE,
  pjMinimumFanLevel: null,
  revision: 0,
};

function readSettings(row: Record<string, unknown>) {
  const rule = parseAudienceRule(row.audience, row.minimum_fan_level);
  const pj = parseAudienceRule(row.pj_audience, row.pj_minimum_fan_level);
  const revision = row.revision;
  if (
    !rule ||
    !pj ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 1
  ) {
    throw new Error('Configuración de audiencia no válida.');
  }
  return {
    ...rule,
    pjAudience: pj.audience,
    pjMinimumFanLevel: pj.minimumFanLevel,
    revision,
  };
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

export async function storeChatVoiceSettings(
  userId: string,
  rule: AudienceRule,
  voice: 'browser' | 'paisana_jacinta',
) {
  const client = await createServerAuthClient(true);
  const { data, error } = await client
    .from('live_chat_voice_settings')
    .upsert(
      {
        user_id: userId,
        ...(voice === 'paisana_jacinta'
          ? { pj_audience: rule.audience, pj_minimum_fan_level: rule.minimumFanLevel }
          : { audience: rule.audience, minimum_fan_level: rule.minimumFanLevel }),
      },
      { onConflict: 'user_id', defaultToNull: false },
    )
    .select(ruleColumns)
    .single();
  if (error) throw error;
  return readSettings(data);
}
