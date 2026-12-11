function readPort(value) {
  const port = Number(value || 4100);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT debe ser un puerto entre 1 y 65535.');
  }

  return port;
}

function isValidOrigin(url) {
  const hasSupportedProtocol = ['http:', 'https:'].includes(url.protocol);
  const hasCredentials = Boolean(url.username || url.password);
  const hasPathOrQuery = url.pathname !== '/' || url.search || url.hash;

  return hasSupportedProtocol && !hasCredentials && !hasPathOrQuery;
}

function readWebOrigin(value) {
  try {
    const url = new URL(value || 'http://127.0.0.1:3000');

    if (!isValidOrigin(url)) {
      throw new Error('Origen no valido.');
    }

    return url.origin;
  } catch {
    throw new Error(
      'WEB_ORIGIN debe ser un origen HTTP o HTTPS sin rutas ni credenciales.',
    );
  }
}

/** Unico punto de lectura de variables de entorno. */
export function loadConfig(env = process.env) {
  const port = readPort(env.PORT);
  const webOrigin = readWebOrigin(env.WEB_ORIGIN);
  const controlSecret = env.LIVE_CONTROL_SECRET || '';
  if (!/^[a-f0-9]{64}$/.test(controlSecret)) {
    throw new Error(
      'Configura LIVE_CONTROL_SECRET con la misma clave privada de 64 caracteres hexadecimales en web y backend.',
    );
  }

  return Object.freeze({
    host: '127.0.0.1',
    port,
    webOrigin,
    allowedOrigins: new Set([webOrigin, 'http://localhost:3000']),
    signApiKey: env.SIGN_API_KEY || '',
    controlSecret,
    maxBodyBytes: 2048,
    maxBufferedBytes: 1024 * 1024,
    heartbeatMs: 30000,
  });
}
