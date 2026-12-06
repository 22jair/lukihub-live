import { fishProvider } from './fish';
import type { VoiceProvider } from './types';
const providers: Readonly<Record<string, VoiceProvider>> = Object.freeze({
  fish: fishProvider,
});
export function getVoiceProvider(id: string): VoiceProvider | null {
  return Object.hasOwn(providers, id) ? providers[id] : null;
}
