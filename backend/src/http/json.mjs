import { RequestError } from '../errors.mjs';

function assertJsonContentType(request) {
  const contentType = request.headers['content-type']?.split(';')[0].trim().toLowerCase();

  if (contentType !== 'application/json') {
    throw new RequestError('Se requiere JSON.', 415);
  }
}

async function readBody(request, maxBytes) {
  const chunks = [];
  let size = 0;

  // El socket debe seguir disponible para enviar 413 si el cuerpo excede el limite.
  const stream = request.iterator({ destroyOnReturn: false });

  for await (const chunk of stream) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;

    if (size > maxBytes) {
      request.resume();
      throw new RequestError('Peticion demasiado grande.', 413);
    }

    chunks.push(bytes);
  }

  return Buffer.concat(chunks).toString('utf8');
}

function parseJson(text) {
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw new RequestError('JSON invalido.', 400);
  }
}

export function sendJson(response, status, data) {
  if (response.destroyed || response.writableEnded) {
    return;
  }

  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(data));
}

export async function readJson(request, maxBytes) {
  assertJsonContentType(request);
  const body = await readBody(request, maxBytes);

  return parseJson(body);
}
