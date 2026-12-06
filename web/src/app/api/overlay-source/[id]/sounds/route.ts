import { voiceClipHeader } from '../../../../../../public/shared/chat-voices.mjs';
import { isLinkId, isLinkKey } from '../../../../../features/live/links';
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
  if (request.headers.has(voiceClipHeader)) return unavailable(404);

  try {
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
