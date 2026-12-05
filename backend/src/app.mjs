import { createServer } from 'node:http';
import { createLiveSession } from './live/session.mjs';
import { createSessionRegistry } from './live/session-registry.mjs';
import { createAccountController } from './live/account-controller.mjs';
import { createRequestHandler } from './http/request-handler.mjs';
import { createEventsGateway } from './realtime/events-gateway.mjs';
import { createTikTokConnectorFactory } from './tiktok/connector.mjs';

function startHttpServer(server, config) {
  return new Promise((resolve, reject) => {
    function handleError(error) {
      server.off('listening', handleListening);
      reject(error);
    }

    function handleListening() {
      server.off('error', handleError);
      resolve(server.address());
    }

    server.once('error', handleError);
    server.once('listening', handleListening);
    server.listen(config.port, config.host);
  });
}

function closeHttpServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error && error.code !== 'ERR_SERVER_NOT_RUNNING') {
        reject(error);
        return;
      }

      resolve();
    });

    server.closeIdleConnections?.();
  });
}

async function closeResources({ server, gateway, sessions }) {
  const httpClosing = closeHttpServer(server);
  const results = await Promise.allSettled([
    httpClosing,
    gateway.close(),
    sessions.close(),
  ]);
  const errors = results
    .filter((result) => result.status === 'rejected')
    .map((result) => result.reason);

  if (errors.length > 0) {
    throw new AggregateError(errors, 'No se pudieron cerrar todos los recursos.');
  }
}

function createApplicationLifecycle(resources, config, unsubscribe) {
  let starting;
  let closing;

  function start() {
    if (closing) {
      return Promise.reject(new Error('La aplicacion ya se esta cerrando.'));
    }

    starting ??= startHttpServer(resources.server, config);

    return starting;
  }

  function close() {
    if (closing) {
      return closing;
    }

    unsubscribe();
    closing = Promise.resolve().then(() => closeResources(resources));

    return closing;
  }

  return { server: resources.server, start, close };
}

/** Compone el backend. El puerto se abre unicamente cuando se llama a start(). */
export function createApplication({
  config,
  createSocketServer,
  createHttpServer = createServer,
  createConnector = createTikTokConnectorFactory({ signApiKey: config.signApiKey }),
  timers,
}) {
  let gateway;
  const hasAudioSource = (id) => gateway.hasAudioSource(id);
  const sessions = createSessionRegistry({
    createSession: (id) =>
      createLiveSession({
        createConnector,
        hasAudioSource: () => hasAudioSource(id),
        hasChatSource: () => gateway.hasChatSource(id),
      }),
  });
  const accounts = createAccountController({
    sessions,
    revokeSources: (id) => gateway.revoke(id),
    hasAudioSource,
  });
  const handleRequest = createRequestHandler({
    accounts,
    controlSecret: config.controlSecret,
    allowedOrigins: config.allowedOrigins,
    maxBodyBytes: config.maxBodyBytes,
  });
  const server = createHttpServer(handleRequest);
  const socketServer = createSocketServer({
    noServer: true,
    maxPayload: config.maxBodyBytes,
  });
  gateway = createEventsGateway({
    httpServer: server,
    socketServer,
    sessions,
    controlSecret: config.controlSecret,
    allowedOrigins: config.allowedOrigins,
    heartbeatMs: config.heartbeatMs,
    maxBufferedBytes: config.maxBufferedBytes,
    ...(timers ? { timers } : {}),
  });
  const stopPublishing = sessions.subscribe(gateway.publish);
  const clock = timers || { setInterval, clearInterval };
  const sweep = clock.setInterval(() => {
    void sessions
      .prune()
      .catch((error) => console.error('Fallo al liberar sesiones.', error));
  }, 60_000);
  sweep?.unref?.();

  const unsubscribe = () => {
    clock.clearInterval(sweep);
    stopPublishing();
  };
  const resources = { server, gateway, sessions };

  return createApplicationLifecycle(resources, config, unsubscribe);
}
