import { paisanaJacinta } from '../../../public/shared/chat-voices.mjs';

export async function synthesizePaisanaJacinta(
  text: string,
  key: string,
  signal: AbortSignal,
) {
  const audio = await fetch('https://api.fish.audio/v1/tts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      model: 's3-pro-free',
    },
    body: JSON.stringify({
      text,
      reference_id: paisanaJacinta.referenceId,
      format: 'mp3',
    }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
    redirect: 'error',
  });
  if (
    !audio.ok ||
    !audio.body ||
    !audio.headers.get('content-type')?.startsWith('audio/')
  ) {
    await audio.body?.cancel();
    return null;
  }
  return audio;
}
