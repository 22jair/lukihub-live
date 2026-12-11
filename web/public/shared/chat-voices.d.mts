export interface ChatVoice {
  readonly key: string;
  readonly command: string;
  readonly label: string;
  readonly avatar: string;
  readonly provider: string;
  readonly voiceId: string;
}
export const chatVoices: readonly ChatVoice[];
export const defaultVoiceAvatar: string;
export function getVoiceAvatar(voice: { avatar?: string }): string;
export const defaultChatVoice: ChatVoice;
export const voiceCommandPrefix: RegExp;
export function getChatVoice(key: unknown): ChatVoice | null;
export function getVoiceByCommand(command: unknown): ChatVoice | null;
export const liveVoiceClipPrefix: string;
export const previewVoiceClipPrefix: string;
export const voiceTraceHeader: string;
export const voiceClipHeader: string;
export function isVoiceTraceId(value: unknown): value is string;
export function traceVoice(
  flow: 'live' | 'manual-source' | 'panel',
  traceId: unknown,
  stage: string,
  outcome: string,
): void;
