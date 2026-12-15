export const AUDIO_BUCKET = 'live-emote-audio';
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

export interface AudioAsset {
  path: string;
  fileName: string;
}

export class SoundInputError extends Error {}
