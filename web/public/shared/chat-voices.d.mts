export const paisanaJacinta: {
  key: 'paisana_jacinta';
  command: 'vpj';
  label: string;
  referenceId: string;
};
export const homeroSimpson: { key: 'homero_simpson'; command: 'vhs'; label: string; referenceId: string };
export const fishVoicePrefix: RegExp;
export function getFishVoice(command: string): typeof paisanaJacinta | typeof homeroSimpson;
export const pjTraceHeader: string;
export const pjClipHeader: string;
export function isPjTraceId(value: unknown): value is string;
export function tracePj(
  flow: 'live' | 'manual-source' | 'panel',
  traceId: unknown,
  stage: string,
  outcome: string,
): void;
