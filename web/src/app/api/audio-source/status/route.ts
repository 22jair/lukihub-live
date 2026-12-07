import { getLiveAccess } from '../../../../features/live/lifecycle';
import { controlBackend } from '../../../../features/live/backend-control';

export async function GET(request: Request) {
  const access = await getLiveAccess();
  if (access.status !== 'active')
    return Response.json({ error: 'Inicia sesión de nuevo.' }, { status: 401 });
  try {
    const state = await controlBackend(
      'emote-catalog',
      access.account,
      undefined,
      request.signal,
    );
    return Response.json(
      { audioReady: state.audioReady === true },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return Response.json({ error: 'Estado no disponible.' }, { status: 503 });
  }
}
