import { getAppOrigin } from '../../../../features/auth/config';
import { getLiveAccess } from '../../../../features/live/lifecycle';
import { ensureLiveRuntime } from '../../../../features/live/runtime';
import { LiveControlError } from '../../../../features/live/backend-control';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin()) {
    return Response.json({ error: 'Origen no permitido.' }, { status: 403, headers });
  }
  const auth = await getLiveAccess();
  if (auth.status !== 'active') {
    return Response.json(
      {
        error: 'Inicia sesión para preparar tu sesión de Live.',
        code:
          auth.status === 'unavailable' ? 'LIVE_UNAVAILABLE' : 'LIVE_SESSION_REPLACED',
      },
      { status: auth.status === 'unavailable' ? 503 : 401, headers },
    );
  }
  try {
    const session = await ensureLiveRuntime(auth.account, request.signal);
    return Response.json({ id: session.id, viewToken: session.viewToken }, { headers });
  } catch (error) {
    if (error instanceof LiveControlError && error.code === 'LIVE_SESSION_REPLACED')
      return Response.json(
        { error: error.message, code: error.code },
        { status: 401, headers },
      );
    return Response.json(
      {
        error:
          'No se pudo preparar Live. Comprueba que el backend esté iniciado y vuelve a intentar.',
      },
      { status: 503, headers },
    );
  }
}
