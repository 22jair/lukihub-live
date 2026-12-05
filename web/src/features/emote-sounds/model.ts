export const AUDIO_BUCKET = 'live-emote-audio';
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
export const MAX_STICKERS_PER_REMOVAL = 1500;
export const DEMO_EMOTE = { creatorId: 'demo', id: 'demo', username: '', image: '' };

export const SOUND_AUDIENCE_GROUPS = {
  moderators: 'Moderadores',
  subscribers: 'Suscriptores',
  fan_club: 'Quiéreme',
} as const;

export type SoundAudienceGroup = keyof typeof SOUND_AUDIENCE_GROUPS;

const SOUND_AUDIENCES = {
  public: [],
  moderators: ['moderators'],
  subscribers: ['subscribers'],
  fan_club: ['fan_club'],
  moderators_and_subscribers: ['moderators', 'subscribers'],
  moderators_and_fan_club: ['moderators', 'fan_club'],
  subscribers_and_fan_club: ['subscribers', 'fan_club'],
  moderators_and_subscribers_and_fan_club: ['moderators', 'subscribers', 'fan_club'],
} as const satisfies Record<string, readonly SoundAudienceGroup[]>;

export type SoundAudience = keyof typeof SOUND_AUDIENCES;
export const DEFAULT_SOUND_AUDIENCE: SoundAudience = 'moderators_and_subscribers';
export const MAX_FAN_LEVEL = 999;

export function isSoundAudience(value: unknown): value is SoundAudience {
  return typeof value === 'string' && Object.hasOwn(SOUND_AUDIENCES, value);
}

export function soundAudienceGroups(
  audience: SoundAudience,
): readonly SoundAudienceGroup[] {
  return SOUND_AUDIENCES[audience];
}

export function soundAudienceFromGroups(groups: readonly SoundAudienceGroup[]) {
  if (!groups.length) return null;
  return (
    Object.entries(SOUND_AUDIENCES).find(
      ([, included]) =>
        included.length === groups.length &&
        included.every((group) => groups.includes(group)),
    )?.[0] ?? null
  );
}

export function soundAudienceLabel(rule: SoundRule) {
  const audience = rule.audience ?? DEFAULT_SOUND_AUDIENCE;
  if (audience === 'public') return 'Público';
  return soundAudienceGroups(audience)
    .map((group) =>
      group === 'fan_club'
        ? `Quiéreme nivel ${rule.minimumFanLevel}+`
        : SOUND_AUDIENCE_GROUPS[group],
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

export interface SoundRule {
  path: string;
  creatorId: string;
  emoteId: string;
  fileName: string;
  volume: number;
  cooldown: number;
  enabled: boolean;
  audience: SoundAudience;
  minimumFanLevel: number | null;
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
