import 'server-only';
import type { ChatVoice } from '../../../public/shared/chat-voices.mjs';
import { traceVoice } from '../../../public/shared/chat-voices.mjs';
import { getVoiceProvider } from './providers/registry';
export class VoiceSynthesisError extends Error {
  constructor(public readonly code: 'not-configured' | 'failed') {
    super('Voice synthesis: ' + code);
  }
}
const maxAudioBytes = 1024 * 1024;
// Buffer short, bounded clips so failures occur before a successful response.
export async function synthesizeVoice(
  text: string,
  voice: ChatVoice,
  signal: AbortSignal,
  trace: { flow: 'live' | 'manual-source' | 'panel'; traceId: string },
) {
  const { flow, traceId } = trace;
  const provider = getVoiceProvider(voice.provider);
  const key = provider && process.env[provider.apiKeyEnv]?.trim();
  if (!provider || !key) {
    traceVoice(flow, traceId, 'synthesis', 'not-configured');
    throw new VoiceSynthesisError('not-configured');
  }
  const timeout = AbortSignal.timeout(15_000);
  const combined = AbortSignal.any([signal, timeout]);
  traceVoice(flow, traceId, 'synthesis', 'requested');
  try {
    const { url, init } = provider.buildRequest(text, voice, key);
    const audio = await fetch(url, {
      ...init,
      signal: combined,
      redirect: 'error',
      cache: 'no-store',
    });
    if (
      !audio.ok ||
      !audio.body ||
      audio.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !==
        provider.contentType
    ) {
      traceVoice(
        flow,
        traceId,
        'synthesis',
        audio.ok ? 'invalid-audio' : 'provider-http-' + audio.status,
      );
      await audio.body?.cancel();
      throw new VoiceSynthesisError('failed');
    }
    const reader = audio.body.getReader();
    const cancel = () => {
      void reader.cancel().catch(() => undefined);
    };
    combined.addEventListener('abort', cancel, { once: true });
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    try {
      while (true) {
        combined.throwIfAborted();
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxAudioBytes) throw new VoiceSynthesisError('failed');
        chunks.push(new Uint8Array(value));
      }
    } catch (error) {
      await reader.cancel().catch(() => undefined);
      throw error;
    } finally {
      combined.removeEventListener('abort', cancel);
      reader.releaseLock();
    }
    combined.throwIfAborted();
    if (!size) throw new VoiceSynthesisError('failed');
    traceVoice(flow, traceId, 'synthesis', 'audio-response');
    return new Response(new Blob(chunks, { type: provider.contentType }));
  } catch (error) {
    if (!(error instanceof VoiceSynthesisError))
      traceVoice(
        flow,
        traceId,
        'synthesis',
        timeout.aborted ? 'timeout' : signal.aborted ? 'cancelled' : 'failed',
      );
    throw new VoiceSynthesisError('failed');
  }
}
