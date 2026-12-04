import { RequestError } from '../errors.mjs';
import { verifyControlRequest } from '../security/control-proof.mjs';
import { readJson, sendJson } from './json.mjs';

const PROVIDER_FAILURE_MESSAGE =
  'No se pudo completar la solicitud. Comprueba que el usuario este en vivo y que el proveedor de eventos este disponible.';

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

export function createRequestHandler({
  accounts,
  controlSecret,
  allowedOrigins,
  maxBodyBytes,
}) {
  return async function handleRequest(request, response) {
    try {
      applyCors(request, response, allowedOrigins);
      if (request.method === 'OPTIONS') {
        response.writeHead(204, {
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers':
            'Content-Type,X-Live-Timestamp,X-Live-Signature',
        });
        response.end();
        return;
      }
      let path;
      try {
        path = new URL(request.url, 'http://127.0.0.1').pathname;
      } catch {
        throw new RequestError('Ruta invalida.', 400);
      }
      if (request.method !== 'POST' || path !== '/control') {
        throw new RequestError('Ruta no encontrada.', 404);
      }
      const body = await readJson(request, maxBodyBytes);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new RequestError('El cuerpo debe ser un objeto JSON.', 400);
      }
      verifyControlRequest(controlSecret, request.headers, body);
      const result = await accounts.execute(body);
      sendJson(response, 200, result);
    } catch (error) {
      if (error instanceof RequestError) {
        sendJson(response, error.status, {
          error: error.message,
          ...(error.code ? { code: error.code } : {}),
        });
      } else {
        sendJson(response, 502, { error: PROVIDER_FAILURE_MESSAGE });
      }
    }
  };
}
