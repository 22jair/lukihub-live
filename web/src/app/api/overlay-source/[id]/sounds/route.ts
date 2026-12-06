import { pjClipHeader, tracePj } from '../../../../../../public/shared/chat-voices.mjs';
import { isLinkId, isLinkKey } from '../../../../../features/live/links';
import { takeSourcePreview } from '../../../../../features/chat-voice/source-preview';
import { redeemLivePjTicket } from '../../../../../features/chat-voice/live-source-ticket';
import { synthesizePaisanaJacinta } from '../../../../../features/chat-voice/fish-audio';
import {
  resolveAudioSource,
  signSourceClip,
} from '../../../../../features/emote-sounds/source';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

function unavailable(status: number) {
  return Response.json({ error: 'Fuente de audio no disponible.' }, { status, headers });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const key = request.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!isLinkId(id) || !isLinkKey(key)) return unavailable(404);

  const voiceClip = request.headers.get(pjClipHeader);
  try {
    if (voiceClip?.startsWith('pj-live:')) {
      const fishKey = process.env.FISH_AUDIO_API_KEY?.trim();
      if (!fishKey) return unavailable(503);
      const source = await resolveAudioSource(id, key);
      if (!source?.session) return unavailable(404);
      const ticket = redeemLivePjTicket(source.session, voiceClip.slice(8));
      if (!ticket) return unavailable(404);
      if ('reason' in ticket) {
        tracePj('live', ticket.traceId, 'redemption', ticket.reason);
        return unavailable(404);
      }
      tracePj('live', ticket.traceId, 'redemption', 'accepted');
      const audio = await synthesizePaisanaJacinta(ticket.text, fishKey, request.signal, {
        flow: 'live',
        traceId: ticket.traceId,
      });
      return audio?.body
        ? new Response(audio.body, {
            headers: { ...headers, 'Content-Type': 'audio/mpeg' },
          })
        : unavailable(502);
    }
    if (voiceClip?.startsWith('pj:')) {
      const clipId = voiceClip.slice(3);
      if (!isLinkId(clipId)) return unavailable(404);
      const source = await resolveAudioSource(id, key);
      const preview = source?.session && takeSourcePreview(source.session, clipId);
      if (!preview) return unavailable(404);
      tracePj(
        'manual-source',
        preview.traceId,
        'clip',
        preview.audio ? 'retrieved' : 'expired',
      );
      if (!preview.audio) return unavailable(404);
      return new Response(preview.audio, {
        headers: { ...headers, 'Content-Type': 'audio/mpeg' },
      });
    }
    if (voiceClip !== null) return unavailable(404);

    const emoteClip = new URL(request.url).searchParams.get('clip');
    if (emoteClip !== null) {
      if (!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.mp3$/.test(emoteClip)) return unavailable(404);
      const url = await signSourceClip(id, key, emoteClip);
      return url ? Response.json({ url }, { headers }) : unavailable(404);
    }
    const source = await resolveAudioSource(id, key);
    return source ? Response.json(source, { headers }) : unavailable(404);
  } catch {
    return unavailable(503);
  }
}
