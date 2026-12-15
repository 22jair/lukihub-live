import { getFortuneConfiguration } from '../../../../../features/fortune-cookie/repository';
import { getAppOrigin } from '../../../../../features/auth/config';
import {
  controlBackend,
  LiveControlError,
} from '../../../../../features/live/backend-control';
import { getLiveAccess } from '../../../../../features/live/lifecycle';
import { ensureLiveRuntime } from '../../../../../features/live/runtime';
import { readControlBody } from '../../../../../features/live/control-request';
import { normalizeTikTokUsername } from '../../../../../features/live/settings';
import { getChatVoiceSettings } from '../../../../../features/chat-voice/settings-repository';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};
const commands = new Set(['connect', 'disconnect', 'simulate', 'clear']);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ command: string }> },
) {
  if (request.headers.get('origin') !== getAppOrigin())
    return Response.json({ error: 'Origen no permitido.' }, { status: 403, headers });
  const { command } = await params;
  if (!commands.has(command))
    return Response.json({ error: 'Acción no disponible.' }, { status: 404, headers });
  const access = await getLiveAccess();
  if (access.status !== 'active')
    return Response.json(
      {
        error: 'Inicia sesión nuevamente.',
        code:
          access.status === 'unavailable' ? 'LIVE_UNAVAILABLE' : 'LIVE_SESSION_REPLACED',
      },
      { status: access.status === 'unavailable' ? 503 : 401, headers },
    );
  let username: string | undefined;
  try {
    const body = await readControlBody(request);
    if (command === 'connect') {
      const name = normalizeTikTokUsername(body.username);
      if (!name) throw new Error('Ingresa un usuario de TikTok válido.');
      username = name;
    }
  } catch {
    return Response.json(
      { error: 'Revisa el usuario y el formato de la solicitud.' },
      { status: 400, headers },
    );
  }
  try {
    await ensureLiveRuntime(access.account, request.signal);
    if (command === 'connect') {
      const fortune = await getFortuneConfiguration(access.account.userId);
      await controlBackend(
        'fortune-settings',
        access.account,
        undefined,
        request.signal,
        fortune,
      );

      const settings = await getChatVoiceSettings(access.account.userId).catch(
        () => null,
      );
      if (settings) {
        await controlBackend(
          'chat-session',
          access.account,
          undefined,
          request.signal,
          settings,
        );
      }
    }
    const result = await controlBackend(
      command,
      access.account,
      username,
      request.signal,
    );
    return Response.json(result, { headers });
  } catch (error) {
    if (error instanceof LiveControlError && error.code === 'LIVE_SESSION_REPLACED')
      return Response.json(
        { error: error.message, code: error.code },
        { status: 401, headers },
      );
    return Response.json(
      {
        error:
          error instanceof LiveControlError
            ? error.message
            : 'No pudimos completar la acción. Comprueba el backend y reintenta.',
      },
      { status: 503, headers },
    );
  }
}
