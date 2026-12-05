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
  syncing: boolean;
}

async function requestSoundSettings(
  signal: AbortSignal,
  form?: FormData,
  syncId?: string,
) {
  const url = syncId
    ? '/api/emote-sounds?sync=' + encodeURIComponent(syncId)
    : '/api/emote-sounds';
  const response = await fetch(url, {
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
  const [syncId, setSyncId] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let refreshing = false;

    async function refresh() {
      if (refreshing || document.hidden || controller.signal.aborted) return;
      clearTimeout(timer);
      refreshing = true;
      try {
        if (!initialized.current) {
          await sendSoundAction('initialize', controller.signal);
          if (controller.signal.aborted) return;
          initialized.current = true;
        }
        const data: Settings = await requestSoundSettings(
          controller.signal,
          undefined,
          syncId,
        );
        if (controller.signal.aborted) return;
        setSettings(data);
        setLoadError('');
        if (syncId && !data.syncing) setSyncId('');
      } catch (error) {
        if (!controller.signal.aborted)
          setLoadError(
            error instanceof Error
              ? error.message
              : 'No se pudo cargar la configuración.',
          );
      } finally {
        refreshing = false;
        if (syncId && !document.hidden && !controller.signal.aborted) {
          timer = setTimeout(refresh, 7000);
        }
      }
    }

    function onVisibilityChange() {
      if (document.hidden) clearTimeout(timer);
      else void refresh();
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [revision, syncId]);

  return { settings, loadError, syncId, setSyncId };
}
