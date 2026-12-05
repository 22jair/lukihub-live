import { getSpokenText } from './comments';
import type { ChatComment, ReadingMode } from './comments';

export interface VoiceSettings {
  voice?: SpeechSynthesisVoice;
  volume: number;
  rate: number;
}

interface PendingSpeech {
  text: string;
  settings: VoiceSettings;
  queuedAt: number;
  username?: string;
}

const maxPending = 4;
const maxWaitMs = 10_000;
const speakerCooldownMs = 8_000;
const repeatCooldownMs = 12_000;
const maxRemembered = 128;

export function createVoicePlayer({
  synthesis,
  onRead,
  onPreviewEnd,
  onError,
  now = Date.now,
}: {
  synthesis: Pick<SpeechSynthesis, 'speak' | 'cancel'>;
  onRead: (speech: { text: string; username: string }) => void;
  onPreviewEnd: () => void;
  onError: (error: string) => void;
  now?: () => number;
}) {
  let pending: PendingSpeech[] = [];
  let current: SpeechSynthesisUtterance | null = null;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  const speakers = new Map<string, number>();
  const messages = new Map<string, number>();

  function prunePending(time: number) {
    pending = pending.filter((speech) => time - speech.queuedAt < maxWaitMs);
  }

  function remember(history: Map<string, number>, key: string, time: number) {
    history.delete(key);
    history.set(key, time);
    if (history.size > maxRemembered) {
      const oldest = history.keys().next();
      if (!oldest.done) history.delete(oldest.value);
    }
  }

  function clear() {
    pending = [];
    speakers.clear();
    messages.clear();
    clearTimeout(watchdog);
    if (current) {
      current = null;
      synthesis.cancel();
    }
  }

  function play(speech: PendingSpeech) {
    const utterance = new SpeechSynthesisUtterance(speech.text);
    const { voice, volume, rate } = speech.settings;
    utterance.lang = voice?.lang || 'es-PE';
    if (voice) utterance.voice = voice;
    utterance.volume = volume;
    utterance.rate = rate;
    const finish = (error?: string) => {
      if (current !== utterance) return;
      clearTimeout(watchdog);
      current = null;
      if (error) {
        clear();
        onError(error);
        return;
      }
      if (!speech.username) onPreviewEnd();
      prunePending(now());
      const next = pending.shift();
      if (next) play(next);
    };
    utterance.onstart = () => {
      if (current === utterance && speech.username) {
        onRead({ text: speech.text, username: speech.username });
      }
    };
    utterance.onend = () => finish();
    utterance.onerror = (event) => finish(event.error || 'synthesis-failed');
    current = utterance;
    watchdog = setTimeout(() => {
      if (current !== utterance) return;
      clear();
      onError('timeout');
    }, 20_000);
    try {
      synthesis.speak(utterance);
    } catch {
      finish('synthesis-failed');
    }
  }

  function enqueue(comment: ChatComment, mode: ReadingMode, settings: VoiceSettings) {
    const text = getSpokenText(comment.text, mode);
    if (!text) return;
    const time = now();
    prunePending(time);
    const messageKey = text.toLowerCase();
    if (
      pending.length >= maxPending ||
      time - (speakers.get(comment.username) ?? -Infinity) < speakerCooldownMs ||
      time - (messages.get(messageKey) ?? -Infinity) < repeatCooldownMs
    ) {
      return;
    }
    remember(speakers, comment.username, time);
    remember(messages, messageKey, time);
    const speech = { text, settings, queuedAt: time, username: comment.username };
    if (current) pending.push(speech);
    else play(speech);
  }

  function preview(settings: VoiceSettings) {
    clear();
    play({
      text: 'Hola, así se escuchará el chat de tu directo.',
      settings,
      queuedAt: now(),
    });
  }

  return { clear, enqueue, preview };
}
