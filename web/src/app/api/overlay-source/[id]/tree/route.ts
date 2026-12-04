import { resolveTreeSource } from '../../../../../features/community-tree/repository';
import { isLinkId, isLinkKey } from '../../../../../features/live/links';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const key = request.headers.get('authorization')?.match(/^Bearer ([0-9a-f]+)$/)?.[1];
  if (!isLinkId(id) || !isLinkKey(key))
    return new Response(null, { status: 404, headers });

  try {
    const settings = await resolveTreeSource(id, key);
    if (!settings) return new Response(null, { status: 404, headers });
    return Response.json(settings, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
