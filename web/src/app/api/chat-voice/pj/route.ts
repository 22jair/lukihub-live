import { randomUUID } from 'node:crypto';
import { getFishVoice, pjTraceHeader, tracePj } from '../../../../../public/shared/chat-voices.mjs';
import { synthesizePaisanaJacinta } from '../../../../features/chat-voice/fish-audio';
import { getAppOrigin } from '../../../../features/auth/config';
import { getSpokenText } from '../../../../features/chat-voice/comments';
import { getLiveAccess } from '../../../../features/live/lifecycle';
import { controlBackend } from '../../../../features/live/backend-control';
import { readControlBody } from '../../../../features/live/control-request';
import { isLinkId } from '../../../../features/live/links';
import {
  discardSourcePreview,
  storeSourcePreview,
} from '../../../../features/chat-voice/source-preview';

const cooldownUntil = new Map<string, number>();
const headers = { 'Cache-Control': 'private, no-store' };

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin()) {
    return new Response(null, { status: 403, headers });
  }

  const body = await readControlBody(request).catch(() => null);
  const text = body?.text;
  if (
    typeof text !== 'string' ||
    !text ||
    text.length > 280 ||
    getSpokenText(`!voz ${text}`, 'command') !== text
  ) {
    return new Response(null, { status: 400, headers });
  }
  const toSource = body?.source === true;

  const access = await getLiveAccess();
  if (access.status !== 'active') {
    return new Response(null, { status: 401, headers });
  }

  const flow = toSource ? 'manual-source' : 'panel';
  const traceId = randomUUID();
  const traceHeaders = { ...headers, [pjTraceHeader]: traceId };
  function reply(status: number, stage: string, outcome: string) {
    tracePj(flow, traceId, stage, outcome);
    return new Response(null, { status, headers: traceHeaders });
  }
  tracePj(flow, traceId, 'request', 'accepted');

  const key = process.env.FISH_AUDIO_API_KEY?.trim();
  if (!key) return reply(503, 'synthesis', 'missing-key');

  const now = Date.now();
  for (const [id, until] of cooldownUntil) {
    if (until <= now) cooldownUntil.delete(id);
  }
  const id = access.account.userId;
  if (cooldownUntil.has(id) || cooldownUntil.size >= 256) {
    return reply(429, 'request', 'rate-limited');
  }
  cooldownUntil.set(id, now + 8_000);

  try {
    let runtime = null;
    if (toSource) {
      try {
        runtime = await controlBackend(
          'emote-pj-preview',
          access.account,
          undefined,
          request.signal,
        );
      } catch {
        return reply(409, 'delivery', 'source-unavailable');
      }
    }
    if (toSource && !isLinkId(runtime?.id)) {
      return reply(502, 'delivery', 'invalid-runtime');
    }
    const audio = await synthesizePaisanaJacinta(text, key, request.signal, {
      flow,
      traceId,
    }, getFishVoice(body?.command === 'vhs' ? 'vhs' : 'vpj').referenceId);
    if (!audio?.body) return new Response(null, { status: 502, headers: traceHeaders });
    if (toSource) {
      const id = storeSourcePreview(runtime.id, await audio.blob(), traceId);
      if (!id) return reply(502, 'delivery', 'preview-unavailable');
      try {
        await controlBackend(
          'emote-pj-preview',
          access.account,
          undefined,
          request.signal,
          {
            clipId: id,
            traceId,
          },
        );
      } catch {
        discardSourcePreview(id);
        return reply(409, 'delivery', 'source-unavailable');
      }
      return reply(204, 'delivery', 'forwarded');
    }
    return new Response(audio.body, {
      headers: { ...traceHeaders, 'Content-Type': 'audio/mpeg' },
    });
  } catch {
    return reply(502, 'response', 'failed');
  }
}
