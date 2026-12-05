import { isLinkId, isLinkKey } from '../../../../../features/live/links';
import { takeSourcePreview } from '../../../../../features/chat-voice/source-preview';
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
  const clip = new URL(request.url).searchParams.get('clip');
  if (!isLinkId(id) || !isLinkKey(key)) return unavailable(404);

  try {
    if (clip?.startsWith('pj:')) {
      const clipId = clip.slice(3);
      if (!isLinkId(clipId)) return unavailable(404);
      const source = await resolveAudioSource(id, key);
      const audio = source?.session && takeSourcePreview(source.session, clipId);
      return audio
        ? new Response(audio, { headers: { ...headers, 'Content-Type': 'audio/mpeg' } })
        : unavailable(404);
    }
    if (clip !== null) {
      if (!/^[a-f0-9-]{36}\/[a-f0-9-]{36}\.mp3$/.test(clip)) return unavailable(404);
      const url = await signSourceClip(id, key, clip);
      return url ? Response.json({ url }, { headers }) : unavailable(404);
    }
    const source = await resolveAudioSource(id, key);
    return source ? Response.json(source, { headers }) : unavailable(404);
  } catch {
    return unavailable(503);
  }
}
