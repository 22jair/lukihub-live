import { getAppOrigin } from '../../../../features/auth/config';
import { getAuthState } from '../../../../features/auth/server';
import { ensureJarRuntime } from '../../../../features/live/jar-runtime';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin()) {
    return Response.json({ error: 'Origen no permitido.' }, { status: 403, headers });
  }
  const auth = await getAuthState();
  if (auth.status !== 'authenticated') {
    return Response.json(
      { error: 'Inicia sesión para preparar tu jarra.' },
      { status: auth.status === 'unavailable' ? 503 : 401, headers },
    );
  }
  try {
    const session = await ensureJarRuntime(auth.user.id, request.signal);
    return Response.json(session, { headers });
  } catch {
    return Response.json(
      {
        error:
          'No se pudo preparar la jarra. Comprueba que el backend esté iniciado y vuelve a intentar.',
      },
      { status: 503, headers },
    );
  }
}
