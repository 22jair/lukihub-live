import {
  AUDIENCE_GROUPS,
  DEFAULT_AUDIENCE,
  audienceGroups,
} from '../../../public/shared/live-audience.mjs';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';

export const AUDIO_BUCKET = 'live-emote-audio';
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
export const MAX_STICKERS_PER_REMOVAL = 1500;
export const DEMO_EMOTE = { creatorId: 'demo', id: 'demo', username: '', image: '' };

export function soundAudienceLabel(rule: SoundRule) {
  const audience = rule.audience ?? DEFAULT_AUDIENCE;
  if (audience === 'public') return 'Público';
  return audienceGroups(audience)
    .map((group) =>
      group === 'fan_club'
        ? `Quiéreme nivel ${rule.minimumFanLevel}+`
        : AUDIENCE_GROUPS[group],
    )
    .join(' · ');
}

export interface DetectedEmote {
  creatorId: string;
  id: string;
  username: string;
  image: string;
}

export interface AudioAsset {
  path: string;
  fileName: string;
}

export interface SoundRule extends AudienceRule {
  path: string;
  creatorId: string;
  emoteId: string;
  fileName: string;
  volume: number;
  cooldown: number;
  enabled: boolean;
}

export function readEmoteKey(creatorId: unknown, emoteId: unknown) {
  if (creatorId === 'demo' && emoteId === 'demo') return { creatorId, emoteId };
  if (
    typeof creatorId === 'string' &&
    typeof emoteId === 'string' &&
    [creatorId, emoteId].every((id) => /^[1-9]\d{0,29}$/.test(id))
  )
    return { creatorId, emoteId };
  return null;
}

export function getEmoteKey(creatorId: string, emoteId: string) {
  return `${creatorId}:${emoteId}`;
}

export function readRemovableEmotes(values: FormDataEntryValue[]) {
  if (!values.length || values.length > MAX_STICKERS_PER_REMOVAL) return null;
  const emotes = [];
  for (const value of new Set(values)) {
    if (typeof value !== 'string') return null;
    const parts = value.split(':');
    const key = parts.length === 2 ? readEmoteKey(parts[0], parts[1]) : null;
    if (!key || key.emoteId === 'demo') return null;
    emotes.push(key);
  }
  return emotes;
}
