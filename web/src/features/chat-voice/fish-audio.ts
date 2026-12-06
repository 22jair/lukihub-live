import { paisanaJacinta, tracePj } from '../../../public/shared/chat-voices.mjs';

export async function synthesizePaisanaJacinta(
  text: string,
  key: string,
  signal: AbortSignal,
  trace: { flow: 'live' | 'manual-source' | 'panel'; traceId: string },
  referenceId: string = paisanaJacinta.referenceId,
) {
  const { flow, traceId } = trace;
  const timeout = AbortSignal.timeout(12_000);
  tracePj(flow, traceId, 'synthesis', 'requested');
  try {
    const audio = await fetch('https://api.fish.audio/v1/tts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        model: 's3-pro-free',
      },
      body: JSON.stringify({
        text,
        reference_id: referenceId,
        format: 'mp3',
      }),
      signal: AbortSignal.any([signal, timeout]),
      redirect: 'error',
    });
    if (
      !audio.ok ||
      !audio.body ||
      !audio.headers.get('content-type')?.startsWith('audio/')
    ) {
      tracePj(
        flow,
        traceId,
        'synthesis',
        audio.ok ? 'invalid-audio' : `fish-http-${audio.status}`,
      );
      await audio.body?.cancel();
      return null;
    }
    tracePj(flow, traceId, 'synthesis', 'audio-response');
    return audio;
  } catch (error) {
    tracePj(
      flow,
      traceId,
      'synthesis',
      timeout.aborted ? 'timeout' : signal.aborted ? 'cancelled' : 'failed',
    );
    throw error;
  }
}
