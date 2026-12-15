import { controlBackend } from '../../../../../features/live/backend-control';
import { resolveFortuneSource } from '../../../../../features/fortune-cookie/repository';
import { isLinkId, isLinkKey } from '../../../../../features/live/links';

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const key = request.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!isLinkId(id) || !isLinkKey(key)) return json({ error: 'Enlace no válido.' }, 404);
  try {
    const source = await resolveFortuneSource(id, key);
    if (!source) return json({ error: 'Enlace no válido.' }, 404);
    let live = null;
    if (isLinkId(source.session) && isLinkKey(source.token)) {
      await controlBackend('fortune-source', null, undefined, request.signal, source);
      live = { session: source.session, token: source.token };
    }
    return json({ settings: source.settings, live });
  } catch {
    return json(
      { error: 'No se pudo cargar la configuración. Recarga la fuente para reintentar.' },
      503,
    );
  }
}
