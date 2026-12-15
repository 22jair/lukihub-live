import { getAppOrigin } from '../../../features/auth/config';
import { getLiveAccess } from '../../../features/live/lifecycle';
import { readControlBody } from '../../../features/live/control-request';
import { saveFortuneSettings } from '../../../features/fortune-cookie/repository';
import { parseFortuneSettings } from '../../../../public/overlays/fortune-cookie/model.mjs';

function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin())
    return json({ error: 'Origen no permitido.' }, 403);
  const access = await getLiveAccess();
  if (access.status !== 'active')
    return json(
      { error: 'Inicia sesión para guardar.' },
      access.status === 'unavailable' ? 503 : 401,
    );
  let settings;
  try {
    settings = parseFortuneSettings(await readControlBody(request));
  } catch {
    return json({ error: 'Solicitud no válida.' }, 400);
  }
  if (!settings)
    return json({ error: 'Elige un estilo y al menos una categoría válida.' }, 400);
  try {
    return json({ settings: await saveFortuneSettings(access.user.id, settings) });
  } catch {
    return json({ error: 'No se pudo guardar. Vuelve a intentarlo.' }, 503);
  }
}
