import { getAppOrigin } from '../../../features/auth/config';
import { createServerAuthClient } from '../../../features/auth/server';
import { getLiveAccess } from '../../../features/live/lifecycle';
import { SoundInputError } from '../../../features/audio-library/model';
import { readAudioForm } from '../../../features/audio-library/read-form';
import {
  getAudioAssets,
  previewAsset,
  uploadSound,
} from '../../../features/audio-library/repository';

const headers = { 'Cache-Control': 'private, no-store' };

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}

function failure(error: unknown) {
  if (error instanceof SoundInputError) return json({ error: error.message }, 400);
  return json(
    { error: 'No pudimos acceder a tus audios. Revisa la conexión e intenta de nuevo.' },
    503,
  );
}

export async function GET() {
  const access = await getLiveAccess();
  if (access.status !== 'active') return json({ error: 'Inicia sesión de nuevo.' }, 401);
  try {
    const client = await createServerAuthClient();
    return json({ assets: await getAudioAssets(client, access.user.id) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin())
    return json({ error: 'Origen no permitido.' }, 403);
  const access = await getLiveAccess();
  if (access.status !== 'active') return json({ error: 'Inicia sesión de nuevo.' }, 401);
  try {
    const form = await readAudioForm(request);
    const action = form.get('action');
    if (action !== 'upload' && action !== 'listen')
      return json({ error: 'Acción no disponible.' }, 404);
    const client = await createServerAuthClient(true);
    if (action === 'listen') {
      return json({
        url: await previewAsset(client, access.user.id, String(form.get('path') ?? '')),
      });
    }
    const clip = form.get('clip');
    if (!(clip instanceof File)) throw new SoundInputError('Selecciona un MP3.');
    await uploadSound(client, access.user.id, clip);
    return json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
