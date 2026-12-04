'use client';

import { useEffect, useRef, useState } from 'react';
import type { AudioAsset, DetectedEmote, SoundRule } from '../model';
import type { LiveStatus } from '../../live/protocol';

interface Settings {
  assets: AudioAsset[];
  emotes: DetectedEmote[];
  rules: SoundRule[];
  status: LiveStatus;
  creatorIdentified: boolean;
  audioReady: boolean;
}

async function requestSoundSettings(signal: AbortSignal, form?: FormData) {
  const response = await fetch('/api/emote-sounds', {
    ...(form ? { method: 'POST', body: form } : {}),
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || 'No se pudo cargar la configuración.');
  return result;
}

export function sendSoundAction(
  action: string,
  signal: AbortSignal,
  form = new FormData(),
) {
  form.set('action', action);
  return requestSoundSettings(signal, form);
}

export function useSoundSettings(revision: number) {
  const initialized = useRef(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function refresh() {
      try {
        if (!initialized.current) {
          await sendSoundAction('initialize', controller.signal);
          if (controller.signal.aborted) return;
          initialized.current = true;
        }
        if (!document.hidden) {
          const data = await requestSoundSettings(controller.signal);
          if (controller.signal.aborted) return;
          setSettings(data);
          setLoadError('');
        }
      } catch (error) {
        if (!controller.signal.aborted)
          setLoadError(
            error instanceof Error
              ? error.message
              : 'No se pudo cargar la configuración.',
          );
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 7000);
      }
    }

    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [revision]);

  return { settings, loadError };
}
