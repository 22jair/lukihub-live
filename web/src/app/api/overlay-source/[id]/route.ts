import { isLinkId, isLinkKey } from '../../../../features/live/links';
import { resolveJarSource } from '../../../../features/live/links-repository';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const key = request.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!isLinkId(id) || !isLinkKey(key))
    return Response.json({ error: 'Fuente no disponible.' }, { status: 404, headers });
  try {
    const source = await resolveJarSource(id, key);
    if (!source)
      return Response.json({ error: 'Fuente no disponible.' }, { status: 404, headers });
    return Response.json({ session: source.session, token: source.token }, { headers });
  } catch {
    return Response.json(
      { error: 'La fuente no está disponible temporalmente.' },
      { status: 503, headers },
    );
  }
}
