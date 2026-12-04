import { RequestError } from '../errors.mjs';

const OPEN = 1;

function ignoreClientError() {
  // Una fuente con errores se descarta sin interrumpir a las demas.
}

class EventsGateway {
  #httpServer;
  #socketServer;
  #sessions;
  #clients = new Map();
  #audioSources = new Map();
  #controlSecret;
  #allowedOrigins;
  #maxBufferedBytes;
  #timers;
  #heartbeat;
  #onUpgrade;
  #onConnection;
  #closed = false;
  #closing;

  constructor({
    httpServer,
    socketServer,
    sessions,
    controlSecret,
    allowedOrigins,
    heartbeatMs,
    maxBufferedBytes,
    timers = { setInterval, clearInterval },
  }) {
    this.#httpServer = httpServer;
    this.#socketServer = socketServer;
    this.#sessions = sessions;
    this.#controlSecret = controlSecret;
    this.#allowedOrigins = allowedOrigins;
    this.#maxBufferedBytes = maxBufferedBytes;
    this.#timers = timers;

    this.#onUpgrade = this.#handleUpgrade.bind(this);
    this.#onConnection = this.#handleConnection.bind(this);
    this.publish = this.publish.bind(this);

    this.#heartbeat = timers.setInterval(() => this.#checkClients(), heartbeatMs);
    httpServer.on('upgrade', this.#onUpgrade);
    socketServer.on('connection', this.#onConnection);
  }

  publish(sessionId, event) {
    if (this.#closed) {
      return;
    }

    const message = JSON.stringify(event);
    if (event.type.startsWith('audio-')) {
      const source = this.#audioSources.get(sessionId);
      if (source) {
        this.#sendToClient(source, message);
      }
      return;
    }

    for (const [client, membership] of this.#clients) {
      if (
        membership.sessionId === sessionId &&
        (!membership.audio || event.type === 'status')
      ) {
        this.#sendToClient(client, message);
      }
    }
  }

  hasAudioSource(sessionId) {
    return this.#audioSources.get(sessionId)?.readyState === OPEN;
  }

  revoke(sessionId) {
    this.#audioSources.delete(sessionId);
    for (const [client, membership] of this.#clients) {
      if (membership.sessionId === sessionId) {
        client.close(4401, 'Sesion de Live cerrada');
      }
    }
  }

  close() {
    if (this.#closing) {
      return this.#closing;
    }

    this.#closed = true;
    this.#timers.clearInterval(this.#heartbeat);
    this.#httpServer.off('upgrade', this.#onUpgrade);
    this.#socketServer.off('connection', this.#onConnection);

    for (const client of this.#socketServer.clients) {
      client.terminate();
    }

    this.#closing = this.#closeSocketServer();

    return this.#closing;
  }

  #authorizeUpgrade(request) {
    const origin = request.headers.origin;
    const url = new URL(request.url, 'http://127.0.0.1');

    if (this.#closed || url.pathname !== '/events') {
      throw new Error('Conexion no permitida.');
    }

    if (origin && origin !== 'null' && !this.#allowedOrigins.has(origin)) {
      throw new RequestError('Origen de fuente no permitido.', 403);
    }

    const id = url.searchParams.get('session');
    const token = url.searchParams.get('token');
    const audio = url.searchParams.get('channel') === 'audio';
    const entry = audio
      ? this.#sessions.authorizeAudio(id, token, this.#controlSecret)
      : this.#sessions.authorizeView(id, token);
    return { entry, audio, replay: !audio && url.searchParams.get('replay') !== '0' };
  }

  #handleUpgrade(request, socket, head) {
    try {
      const { entry, replay, audio } = this.#authorizeUpgrade(request);
      this.#socketServer.handleUpgrade(request, socket, head, (client) => {
        this.#socketServer.emit('connection', client, entry, { replay, audio });
      });
    } catch (error) {
      if (error instanceof RequestError && [401, 403].includes(error.status)) {
        // El código de cierre permite informar de un enlace vencido sin enviar datos.
        this.#socketServer.handleUpgrade(request, socket, head, (client) => {
          client.on('error', ignoreClientError);
          const code = error.status === 401 ? 4401 : 4403;
          client.close(
            code,
            error.status === 401 ? 'Sesion no valida o vencida' : 'Origen no permitido',
          );
        });
      } else {
        socket.destroy();
      }
    }
  }

  #handleConnection(client, entry, { replay = true, audio = false } = {}) {
    if (this.#closed || !entry) {
      client.terminate();
      return;
    }

    try {
      const release = this.#sessions.retain(entry.id);
      this.#clients.set(client, { sessionId: entry.id, audio });
      client.once('close', () => {
        this.#clients.delete(client);
        release();
        if (this.#audioSources.get(entry.id) === client) {
          this.#audioSources.delete(entry.id);
          this.#promoteAudioSource(entry.id);
        }
      });
      client.alive = true;
      client.on('pong', () => {
        client.alive = true;
      });
      client.on('error', ignoreClientError);
      this.#sendToClient(client, JSON.stringify(entry.session.status));
      if (audio) {
        if (this.#audioSources.has(entry.id)) {
          this.#sendAudioState(client, false);
        } else {
          this.#promoteAudioSource(entry.id);
        }
      }
      if (replay) {
        this.#sendToClient(client, JSON.stringify(entry.session.jarState));
      }
    } catch {
      client.terminate();
    }
  }

  #promoteAudioSource(id) {
    if (this.#closed) {
      return;
    }
    for (const [client, membership] of this.#clients) {
      if (membership.sessionId === id && membership.audio && client.readyState === OPEN) {
        this.#audioSources.set(id, client);
        this.#sendAudioState(client, true);
        return;
      }
    }
  }

  #sendAudioState(client, active) {
    this.#sendToClient(client, JSON.stringify({ type: 'audio-source', active }));
  }

  #sendToClient(client, message) {
    if (client.readyState !== OPEN) {
      return;
    }

    try {
      if (client.bufferedAmount > this.#maxBufferedBytes) {
        client.close(1013, 'Cliente lento');
      } else {
        client.send(message);
      }
    } catch {
      client.terminate();
    }
  }

  #checkClients() {
    for (const client of this.#socketServer.clients) {
      this.#pingClient(client);
    }
  }

  #pingClient(client) {
    if (client.readyState !== OPEN) {
      return;
    }

    if (!client.alive) {
      client.terminate();
      return;
    }

    client.alive = false;

    try {
      client.ping();
    } catch {
      client.terminate();
    }
  }

  #closeSocketServer() {
    return new Promise((resolve, reject) => {
      this.#socketServer.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
}

export function createEventsGateway(options) {
  return new EventsGateway(options);
}
