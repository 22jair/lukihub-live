import type { ChatVoice } from '../../../../public/shared/chat-voices.mjs';
export interface VoiceProvider {
  readonly apiKeyEnv: string;
  readonly contentType: `audio/${string}`;
  buildRequest(
    text: string,
    voice: ChatVoice,
    key: string,
  ): { url: string; init: RequestInit };
}
