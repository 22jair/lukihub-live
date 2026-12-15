import type { AudioAsset } from './model';

async function requestLibrary(signal: AbortSignal, form?: FormData) {
  const response = await fetch('/api/audio-library', {
    ...(form ? { method: 'POST', body: form } : {}),
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'No pudimos acceder a tus audios.');
  return result;
}

export async function loadAudioLibrary(signal: AbortSignal): Promise<AudioAsset[]> {
  const result = await requestLibrary(signal);
  return result.assets;
}

export function sendAudioLibraryAction(
  action: 'upload' | 'listen',
  signal: AbortSignal,
  form: FormData,
) {
  form.set('action', action);
  return requestLibrary(signal, form);
}
