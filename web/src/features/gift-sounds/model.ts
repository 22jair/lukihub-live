import type { AudienceRule } from '../../../public/shared/live-audience.mjs';

export interface GiftSoundRule extends AudienceRule {
  giftId: string;
  path: string;
  volume: number;
  cooldown: number;
  enabled: boolean;
}

export function isGiftId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9]\d{0,29}$/.test(value);
}
