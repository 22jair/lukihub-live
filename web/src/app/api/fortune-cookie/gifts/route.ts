import { getLiveAccess } from '../../../../features/live/lifecycle';
import { ensureLiveRuntime } from '../../../../features/live/runtime';
import {
  controlBackend,
  LiveControlError,
} from '../../../../features/live/backend-control';

export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const access = await getLiveAccess();
  if (access.status !== 'active')
    return Response.json(
      { error: 'Inicia sesión nuevamente.' },
      { status: 401, headers },
    );
  try {
    await ensureLiveRuntime(access.account, request.signal);
    return Response.json(
      await controlBackend('gift-catalog', access.account, undefined, request.signal),
      { headers },
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof LiveControlError
            ? error.message
            : 'No se pudieron cargar los regalos. Conecta tu LIVE y reintenta.',
      },
      { status: error instanceof LiveControlError ? error.status : 503, headers },
    );
  }
}
