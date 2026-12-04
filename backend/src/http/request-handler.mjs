import { RequestError } from '../errors.mjs';
import { readJson, sendJson } from './json.mjs';

const PROVIDER_FAILURE_MESSAGE =
  'No se pudo completar la solicitud. ' +
  'Comprueba que el usuario este en vivo y que el proveedor de eventos este disponible.';

function createRoutes() {
  return new Map([
    ['GET /status', (session) => session.status],
    [
      'POST /connect',
      async (session, body) => {
        await session.connect(body?.username);
        return session.status;
      },
    ],
    [
      'POST /disconnect',
      async (session) => {
        await session.disconnect();
        return session.status;
      },
    ],
    ['POST /simulate', (session) => session.simulate()],
    ['POST /clear', (session) => session.clearJar()],
  ]);
}

function applyCors(request, response, allowedOrigins) {
  const origin = request.headers.origin;

  if (origin && !allowedOrigins.has(origin)) {
    throw new RequestError('Origen no permitido.', 403);
  }

  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');

  if (origin) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Vary', 'Origin');
  }
}

function sendPreflightResponse(response) {
  response.writeHead(204, {
    'Access-Control-Allow-Methods': 'GET,POST',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Session-Id',
  });
  response.end();
}

function readRouteKey(request) {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    return `${request.method} ${url.pathname}`;
  } catch {
    throw new RequestError('Ruta invalida.', 400);
  }
}

function authorizeSession(request, sessions) {
  const authorization = request.headers.authorization;
  const token =
    typeof authorization === 'string' && authorization.startsWith('Bearer ')
      ? authorization.slice(7)
      : '';

  return sessions.authorizeControl(request.headers['x-session-id'], token).session;
}

function sendErrorResponse(response, error) {
  if (error instanceof RequestError) {
    sendJson(response, error.status, { error: error.message });
    return;
  }

  sendJson(response, 502, { error: PROVIDER_FAILURE_MESSAGE });
}

export function createRequestHandler({ sessions, allowedOrigins, maxBodyBytes }) {
  const routes = createRoutes();

  return async function handleRequest(request, response) {
    try {
      applyCors(request, response, allowedOrigins);

      if (request.method === 'OPTIONS') {
        sendPreflightResponse(response);
        return;
      }

      const key = readRouteKey(request);
      const route = routes.get(key);

      if (!route && key !== 'POST /sessions') {
        throw new RequestError('Ruta no encontrada.', 404);
      }

      if (key === 'POST /sessions') {
        await readJson(request, maxBodyBytes);
        sendJson(response, 201, sessions.create());
        return;
      }

      const session = authorizeSession(request, sessions);
      const body =
        request.method === 'POST' ? await readJson(request, maxBodyBytes) : undefined;
      const result = await route(session, body);
      sendJson(response, 200, result);
    } catch (error) {
      sendErrorResponse(response, error);
    }
  };
}
