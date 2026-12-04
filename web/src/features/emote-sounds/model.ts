export const AUDIO_BUCKET = 'live-emote-audio';
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
export const DEMO_EMOTE = { creatorId: 'demo', id: 'demo', username: '', image: '' };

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
