import { synthesizePaisanaJacinta } from '../../../../features/chat-voice/fish-audio';
import { getAppOrigin } from '../../../../features/auth/config';
import { getSpokenText } from '../../../../features/chat-voice/comments';
import { getLiveAccess } from '../../../../features/live/lifecycle';
import { controlBackend } from '../../../../features/live/backend-control';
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

  const text = new URL(request.url).searchParams.get('text') ?? '';
  const toSource = new URL(request.url).searchParams.get('source') === '1';
  if (!text || text.length > 280 || getSpokenText(`!voz ${text}`, 'command') !== text) {
    return new Response(null, { status: 400, headers });
  }

  const access = await getLiveAccess();
  if (access.status !== 'active') {
    return new Response(null, { status: 401, headers });
  }

  const key = process.env.FISH_AUDIO_API_KEY?.trim();
  if (!key) return new Response(null, { status: 503, headers });

  const now = Date.now();
  for (const [id, until] of cooldownUntil) {
    if (until <= now) cooldownUntil.delete(id);
  }
  const id = access.account.userId;
  if (cooldownUntil.has(id) || cooldownUntil.size >= 256) {
    return new Response(null, { status: 429, headers });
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
        return new Response(null, { status: 409, headers });
      }
    }
    if (toSource && !isLinkId(runtime?.id)) {
      return new Response(null, { status: 502, headers });
    }
    const audio = await synthesizePaisanaJacinta(text, key, request.signal);
    if (!audio?.body) return new Response(null, { status: 502, headers });
    if (toSource) {
      const id = storeSourcePreview(runtime.id, await audio.blob());
      if (!id) return new Response(null, { status: 502, headers });
      try {
        await controlBackend(
          'emote-pj-preview',
          access.account,
          undefined,
          request.signal,
          {
            clipId: id,
          },
        );
      } catch {
        discardSourcePreview(id);
        return new Response(null, { status: 409, headers });
      }
      return new Response(null, { status: 204, headers });
    }
    return new Response(audio.body, {
      headers: { ...headers, 'Content-Type': 'audio/mpeg' },
    });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
