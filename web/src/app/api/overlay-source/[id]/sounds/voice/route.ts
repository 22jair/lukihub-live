import {
  pjClipHeader,
  getChatVoice,
  tracePj,
} from '../../../../../../../public/shared/chat-voices.mjs';
import { synthesizeVoice } from '../../../../../../features/chat-voice/synthesis';
import { redeemLivePjTicket } from '../../../../../../features/chat-voice/live-source-ticket';
import { takeSourcePreview } from '../../../../../../features/chat-voice/source-preview';
import { resolveAudioCapability } from '../../../../../../features/emote-sounds/source';
import { isLinkId, isLinkKey } from '../../../../../../features/live/links';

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
  const voiceClip = request.headers.get(pjClipHeader);
  if (!isLinkId(id) || !isLinkKey(key) || !voiceClip) return unavailable(404);

  try {
    if (voiceClip.startsWith('pj-live:')) {
      const capability = await resolveAudioCapability(id, key);
      if (!capability?.session) return unavailable(404);
      const ticket = redeemLivePjTicket(capability.session, voiceClip.slice(8));
      if (!ticket) return unavailable(404);
      if ('reason' in ticket) {
        tracePj('live', ticket.traceId, 'redemption', ticket.reason);
        return unavailable(404);
      }
      tracePj('live', ticket.traceId, 'redemption', 'accepted');
      const voice = getChatVoice(ticket.voiceKey);
      if (!voice) return unavailable(404);
      const audio = await synthesizeVoice(ticket.text, voice, request.signal, {
        flow: 'live',
        traceId: ticket.traceId,
      });
      const contentType = audio?.headers.get('Content-Type');
      return audio?.body && contentType
        ? new Response(audio.body, {
            headers: { ...headers, 'Content-Type': contentType },
          })
        : unavailable(502);
    }

    if (voiceClip.startsWith('pj:')) {
      const clipId = voiceClip.slice(3);
      if (!isLinkId(clipId)) return unavailable(404);
      const capability = await resolveAudioCapability(id, key);
      const preview =
        capability?.session && takeSourcePreview(capability.session, clipId);
      if (!preview) return unavailable(404);
      tracePj(
        'manual-source',
        preview.traceId,
        'clip',
        preview.audio ? 'retrieved' : 'expired',
      );
      if (!preview.audio) return unavailable(404);
      return new Response(preview.audio, {
        headers: { ...headers, 'Content-Type': preview.audio.type },
      });
    }

    return unavailable(404);
  } catch {
    return unavailable(503);
  }
}
