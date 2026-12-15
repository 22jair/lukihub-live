import { createHmac } from 'node:crypto';
import {
  isVoiceTraceId,
  traceVoice,
  liveVoiceClipPrefix,
} from '../../../web/public/shared/chat-voices.mjs';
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
  #sources = { audio: new Map(), chat: new Map() };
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

    let message;
    if (event.type === 'audio-voice-live') {
      const { traceId, attemptId } = event;
      if (!isVoiceTraceId(traceId) || !isVoiceTraceId(attemptId)) {
        return;
      }
      const payload = Buffer.from(
        JSON.stringify([Date.now(), traceId, event.text, attemptId]),
      ).toString('base64url');
      const signature = createHmac('sha256', this.#controlSecret)
        .update(`${liveVoiceClipPrefix}\n${sessionId}\n${payload}`)
        .digest('hex');
      message = JSON.stringify({
        type: event.type,
        traceId,
        ticket: `${payload}.${signature}`,
      });
      traceVoice('live', traceId, 'ticket', 'issued');
    } else {
      message = JSON.stringify(event);
    }
    if (event.type === 'fortune-state') {
      for (const [client, membership] of this.#clients) {
        if (membership.sessionId === sessionId && membership.channel === 'fortune') {
          this.#sendToClient(client, message);
        }
      }
      return;
    }
    const channel = event.type.startsWith('audio-')
      ? 'audio'
      : event.type.startsWith('chat-')
        ? 'chat'
        : null;
    if (channel) {
      const source = this.#sources[channel].get(sessionId);
      if (source) {
        this.#sendToClient(source, message);
      }
      return;
    }

    for (const [client, membership] of this.#clients) {
      if (
        membership.sessionId === sessionId &&
        (membership.channel === 'view' ||
          (event.type === 'status' && membership.channel !== 'fortune'))
      ) {
        this.#sendToClient(client, message);
      }
    }
  }

  hasAudioSource(sessionId) {
    return this.#sources.audio.get(sessionId)?.readyState === OPEN;
  }

  hasChatSource(sessionId) {
    return this.#sources.chat.get(sessionId)?.readyState === OPEN;
  }

  revoke(sessionId) {
    this.#sources.audio.delete(sessionId);
    this.#sources.chat.delete(sessionId);
    for (const [client, membership] of this.#clients) {
      if (membership.sessionId === sessionId) {
        membership.releaseFortune?.();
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
      this.#clients.get(client)?.releaseFortune?.();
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
    const channel = url.searchParams.get('channel');
    if (channel === 'audio') {
      const entry = this.#sessions.authorizeAudio(id, token, this.#controlSecret);
      return { entry, channel, replay: false };
    }
    if (channel === 'chat') {
      if (!origin || origin === 'null') {
        throw new RequestError('Origen de fuente no permitido.', 403);
      }
      return { entry: this.#sessions.authorizeChat(id, token), channel, replay: false };
    }
    const entry = this.#sessions.authorizeView(id, token);
    if (channel === 'fortune') {
      return { entry, channel, replay: false };
    }
    return { entry, channel: 'view', replay: url.searchParams.get('replay') !== '0' };
  }

  #handleUpgrade(request, socket, head) {
    try {
      const { entry, replay, channel } = this.#authorizeUpgrade(request);
      this.#socketServer.handleUpgrade(request, socket, head, (client) => {
        this.#socketServer.emit('connection', client, entry, { replay, channel });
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

  #handleConnection(client, entry, { replay = true, channel = 'view' } = {}) {
    if (this.#closed || !entry) {
      client.terminate();
      return;
    }

    try {
      const release = this.#sessions.retain(entry.id);
      const sources =
        channel === 'view' || channel === 'fortune' ? null : this.#sources[channel];
      const releaseFortune =
        channel === 'fortune' ? entry.session.fortune.retain() : null;
      this.#clients.set(client, { sessionId: entry.id, channel, releaseFortune });
      client.once('close', () => {
        releaseFortune?.();
        this.#clients.delete(client);
        release();
        if (sources?.get(entry.id) === client) {
          sources.delete(entry.id);
          this.#promoteSource(entry.id, channel);
        }
      });
      client.alive = true;
      client.on('pong', () => {
        client.alive = true;
      });
      client.on('error', ignoreClientError);
      this.#sendToClient(
        client,
        JSON.stringify(
          channel === 'fortune' ? entry.session.fortune.state : entry.session.status,
        ),
      );
      if (sources) {
        if (sources.has(entry.id)) {
          this.#sendSourceState(client, channel, false);
        } else {
          this.#promoteSource(entry.id, channel);
        }
      }
      if (replay) {
        this.#sendToClient(client, JSON.stringify(entry.session.jarState));
      }
    } catch {
      client.terminate();
    }
  }

  #promoteSource(id, channel) {
    if (this.#closed) {
      return;
    }
    for (const [client, membership] of this.#clients) {
      if (
        membership.sessionId === id &&
        membership.channel === channel &&
        client.readyState === OPEN
      ) {
        this.#sources[channel].set(id, client);
        this.#sendSourceState(client, channel, true);
        return;
      }
    }
  }

  #sendSourceState(client, channel, active) {
    this.#sendToClient(client, JSON.stringify({ type: `${channel}-source`, active }));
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
