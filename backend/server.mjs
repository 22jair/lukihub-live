import { WebSocketServer } from 'ws';
import { createApplication } from './src/app.mjs';
import { loadConfig } from './src/config.mjs';

const SHUTDOWN_TIMEOUT_MS = 10000;
const config = loadConfig();
const app = createApplication({
  config,
  createSocketServer: (options) => new WebSocketServer(options),
});

try {
  await app.start();
  console.log(`Backend: http://${config.host}:${config.port}`);
} catch {
  await app.close().catch(() => {});
  console.error(
    'No se pudo iniciar el backend. Comprueba que el puerto este disponible.',
  );
  process.exitCode = 1;
}

function createShutdownDeadline() {
  const deadline = setTimeout(() => {
    console.error('Se agoto el tiempo de cierre del backend.');
    app.server.closeAllConnections();
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  deadline.unref();

  return deadline;
}

let stopping = false;

async function shutdown() {
  if (stopping) {
    return;
  }

  stopping = true;
  const deadline = createShutdownDeadline();

  try {
    await app.close();
  } catch {
    console.error('El backend encontro un error al cerrar sus conexiones.');
    process.exitCode = 1;
  } finally {
    clearTimeout(deadline);
  }
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
