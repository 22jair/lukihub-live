import { getSpokenText } from './comments';
import type { ChatComment, ReadingMode } from './comments';
import {
  voiceCommandPrefix,
  defaultChatVoice,
  getChatVoice,
  getVoiceByCommand,
  voiceTraceHeader,
  traceVoice,
} from '../../../public/shared/chat-voices.mjs';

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
  voiceKey?: string;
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
  let stopRemoteAudio: (() => void) | undefined;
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
    stopRemoteAudio?.();
    if (current) {
      current = null;
      synthesis.cancel();
    }
  }

  function play(speech: PendingSpeech) {
    if (speech.voiceKey) {
      void playRemoteAudio(speech);
      return;
    }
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

  async function playRemoteAudio(speech: PendingSpeech) {
    const controller = new AbortController();
    const audio = new Audio();
    let url: string | undefined;
    function stop() {
      stopRemoteAudio = undefined;
      controller.abort();
      clearTimeout(watchdog);
      audio.onended = audio.onerror = null;
      audio.pause();
      if (url) URL.revokeObjectURL(url);
    }
    function finish(error?: string) {
      if (stopRemoteAudio !== stop) return;
      stop();
      if (!speech.username) {
        if (error) onError(error);
        else onPreviewEnd();
      }
      prunePending(now());
      const next = pending.shift();
      if (next) play(next);
    }
    stopRemoteAudio = stop;
    watchdog = setTimeout(() => finish('voice-failed'), 20_000);
    try {
      const response = await fetch('/api/chat-voice/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: speech.text, voice: speech.voiceKey }),
        signal: controller.signal,
      });
      if (!response.ok) {
        finish(response.status === 503 ? 'voice-not-configured' : 'voice-failed');
        return;
      }
      const clip = await response.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(clip);
      audio.src = url;
      audio.volume = speech.settings.volume;
      audio.playbackRate = speech.settings.rate;
      audio.onended = () => finish();
      audio.onerror = () => finish('voice-failed');
      try {
        await audio.play();
        if (!controller.signal.aborted)
          traceVoice(
            'panel',
            response.headers.get(voiceTraceHeader),
            'playback',
            'started',
          );
      } catch (error) {
        if (!controller.signal.aborted) {
          const blocked =
            error instanceof DOMException && error.name === 'NotAllowedError';
          traceVoice(
            'panel',
            response.headers.get(voiceTraceHeader),
            'playback',
            blocked ? 'blocked' : 'error',
          );
        }
        throw error;
      }
      if (!controller.signal.aborted && speech.username) {
        onRead({ text: speech.text, username: speech.username });
      }
    } catch {
      finish('voice-failed');
    }
  }

  function enqueue(comment: ChatComment, mode: ReadingMode, settings: VoiceSettings) {
    const remoteCommand = voiceCommandPrefix;
    const voiceKey = getVoiceByCommand(remoteCommand.exec(comment.text)?.[1])?.key;
    const text = voiceKey
      ? getSpokenText(comment.text.replace(remoteCommand, '!voz '), 'command')
      : getSpokenText(comment.text, mode);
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
    const speech = {
      text,
      settings,
      queuedAt: time,
      username: comment.username,
      voiceKey,
    };
    if (current || stopRemoteAudio) pending.push(speech);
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

  function previewVoice(
    text: string,
    settings: VoiceSettings,
    voiceKey = defaultChatVoice.key,
  ) {
    const spoken = getSpokenText(`!voz ${text}`, 'command');
    if (!spoken || !getChatVoice(voiceKey)) return false;
    clear();
    play({ text: spoken, settings, queuedAt: now(), voiceKey });
    return true;
  }

  return { clear, enqueue, preview, previewVoice };
}
