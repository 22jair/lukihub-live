export interface ChatVoice {
  readonly key: string;
  readonly command: string;
  readonly label: string;
  readonly provider: string;
  readonly voiceId: string;
}
export const chatVoices: readonly ChatVoice[];
export const defaultChatVoice: ChatVoice;
export const voiceCommandPrefix: RegExp;
export function getChatVoice(key: unknown): ChatVoice | null;
export function getVoiceByCommand(command: unknown): ChatVoice | null;
export const pjTraceHeader: string;
export const pjClipHeader: string;
export function isPjTraceId(value: unknown): value is string;
export function tracePj(
  flow: 'live' | 'manual-source' | 'panel',
  traceId: unknown,
  stage: string,
  outcome: string,
): void;
