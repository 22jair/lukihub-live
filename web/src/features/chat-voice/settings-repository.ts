import 'server-only';
import {
  DEFAULT_AUDIENCE,
  parseAudienceRule,
} from '../../../public/shared/live-audience.mjs';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';
import { chatVoices, getChatVoice } from '../../../public/shared/chat-voices.mjs';
import { createServerAuthClient } from '../auth/server';
const ruleColumns =
  'audience,minimum_fan_level,pj_audience,pj_minimum_fan_level,hs_audience,hs_minimum_fan_level,voice_rules,revision';
const defaultRule: AudienceRule = { audience: DEFAULT_AUDIENCE, minimumFanLevel: null };

function readSettings(row: Record<string, unknown>) {
  const rule = parseAudienceRule(row.audience, row.minimum_fan_level);
  const revision = row.revision;
  if (
    !rule ||
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 0
  )
    throw new Error('Configuración de audiencia no válida.');
  const stored = row.voice_rules as Record<string, AudienceRule> | undefined;
  const legacy: Record<string, AudienceRule | null> = {
    paisana_jacinta: parseAudienceRule(row.pj_audience, row.pj_minimum_fan_level),
    homero_simpson: parseAudienceRule(row.hs_audience, row.hs_minimum_fan_level),
  };
  const voiceRules: Record<string, AudienceRule> = {};
  for (const voice of chatVoices) {
    const value = stored?.[voice.key];
    const parsed = value
      ? parseAudienceRule(value.audience, value.minimumFanLevel)
      : (legacy[voice.key] ?? defaultRule);
    if (!parsed) throw new Error('Configuración de voz no válida.');
    voiceRules[voice.key] = parsed;
  }
  return { ...rule, voiceRules, revision };
}
export async function getChatVoiceSettings(userId: string) {
  const client = await createServerAuthClient();
  const { data, error } = await client
    .from('live_chat_voice_settings')
    .select(ruleColumns)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return readSettings(
    data ?? { audience: DEFAULT_AUDIENCE, minimum_fan_level: null, revision: 0 },
  );
}
export async function storeChatVoiceSettings(
  userId: string,
  rule: AudienceRule,
  voice: string,
) {
  if (voice !== 'browser' && !getChatVoice(voice)) throw new Error('Voz no válida.');
  const client = await createServerAuthClient(true);
  // The RPC derives the owner from auth.uid() and patches one key atomically.
  const { data, error } = await client
    .rpc('set_live_chat_voice_rule', {
      p_voice: voice,
      p_audience: rule.audience,
      p_minimum_fan_level: rule.minimumFanLevel,
    })
    .single();
  if (error) throw error;
  return readSettings(data as Record<string, unknown>);
}
