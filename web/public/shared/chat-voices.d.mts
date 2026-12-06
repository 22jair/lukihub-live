export const paisanaJacinta: {
  key: 'paisana_jacinta';
  command: 'pj';
  label: string;
  referenceId: string;
};
export const paisanaJacintaPrefix: RegExp;
export const pjTraceHeader: string;
export const pjClipHeader: string;
export function isPjTraceId(value: unknown): value is string;
export function tracePj(
  flow: 'live' | 'manual-source' | 'panel',
  traceId: unknown,
  stage: string,
  outcome: string,
): void;
