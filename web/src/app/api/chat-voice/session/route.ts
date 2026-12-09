import { getAppOrigin } from '../../../../features/auth/config';
import { getChatVoiceSettings } from '../../../../features/chat-voice/settings-repository';
import {
  controlBackend,
  LiveControlError,
} from '../../../../features/live/backend-control';
import { getLiveAccess } from '../../../../features/live/lifecycle';
import { parseChatVoiceSession } from '../../../../features/live/protocol';
import {
  cancelVoiceSynthesis,
  resumeVoiceSynthesis,
} from '../../../../features/chat-voice/synthesis-queue';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};

function expired() {
  return Response.json(
    {
      error: 'Tu sesión cambió. Inicia sesión nuevamente.',
      code: 'LIVE_SESSION_REPLACED',
    },
    { status: 401, headers },
  );
}

function unavailable() {
  return Response.json(
    { error: 'No pudimos iniciar el lector. Comprueba la conexión con el servidor.' },
    { status: 503, headers },
  );
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin()) {
    return Response.json({ error: 'Origen no permitido.' }, { status: 403, headers });
  }
  const access = await getLiveAccess();
  if (access.status === 'unavailable') return unavailable();
  if (access.status !== 'active') return expired();

  try {
    const rule = await getChatVoiceSettings(access.account.userId);
    const session = parseChatVoiceSession(
      await controlBackend(
        'chat-session',
        access.account,
        undefined,
        request.signal,
        rule,
      ),
    );
    return session ? Response.json(session, { headers }) : unavailable();
  } catch (error) {
    if (error instanceof LiveControlError && error.code === 'LIVE_SESSION_REPLACED') {
      return expired();
    }
    return unavailable();
  }
}

export async function DELETE(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin()) {
    return new Response(null, { status: 403, headers });
  }
  const access = await getLiveAccess();
  const sessionId =
    access.status === 'active'
      ? access.account.sessionId
      : access.status === 'replaced'
        ? access.account?.previousSessionId
        : null;
  if (sessionId) cancelVoiceSynthesis(sessionId);
  return new Response(null, { status: 204, headers });
}

export async function PATCH(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin()) {
    return new Response(null, { status: 403, headers });
  }
  const access = await getLiveAccess();
  if (access.status === 'active' && access.account.sessionId) {
    resumeVoiceSynthesis(access.account.sessionId);
  }
  return new Response(null, { status: 204, headers });
}
