import type { VoiceProvider } from './types';
export const fishProvider: VoiceProvider = {
  apiKeyEnv: 'FISH_AUDIO_API_KEY',
  contentType: 'audio/mpeg',
  buildRequest(text, voice, key) {
    return {
      url: 'https://api.fish.audio/v1/tts',
      init: {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json',
          model: process.env.FISH_AUDIO_MODEL?.trim() || 's3-pro-free',
        },
        body: JSON.stringify({ text, reference_id: voice.voiceId, format: 'mp3' }),
      },
    };
  },
};
