import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { RequestError } from '../errors.mjs';
import { createAudioToken } from '../security/control-proof.mjs';

/** Conserva una sesión de TikTok por pestaña y autoriza sus controles y fuentes. */
class SessionRegistry {
  #entries = new Map();
  #subscribers = new Set();
  #createSession;
  #now;
  #idleTtlMs;
  #maxSessions;
  #closed = false;
  #closing;

  constructor({ createSession, now = Date.now, idleTtlMs = 300_000, maxSessions = 100 }) {
    this.#createSession = createSession;
    this.#now = now;
    this.#idleTtlMs = idleTtlMs;
    this.#maxSessions = maxSessions;
  }

  create() {
    if (this.#closed) {
      throw new RequestError('El servidor se esta cerrando.', 503);
    }

    if (this.#entries.size >= this.#maxSessions) {
      throw new RequestError('Se alcanzo el limite de sesiones. Intenta mas tarde.', 429);
    }

    const credentials = {
      id: randomUUID(),
      controlToken: randomBytes(32).toString('hex'),
      viewToken: randomBytes(32).toString('hex'),
    };
    const session = this.#createSession(credentials.id);
    const entry = {
      ...credentials,
      chatToken: randomBytes(32).toString('hex'),
      session,
      clients: 0,
      lastActive: this.#now(),
      unsubscribe: session.subscribe((event) => this.#publish(credentials.id, event)),
    };

    this.#entries.set(entry.id, entry);
    return credentials;
  }

  authorizeControl(id, token) {
    return this.#authorize(id, token, 'controlToken');
  }

  authorizeView(id, token) {
    return this.#authorize(id, token, 'viewToken');
  }

  authorizeChat(id, token) {
    return this.#authorize(id, token, 'chatToken');
  }

  authorizeAudio(id, token, secret) {
    const entry = this.#entries.get(id);
    if (
      !entry ||
      !/^[a-f0-9]{64}$/.test(token ?? '') ||
      !timingSafeEqual(
        Buffer.from(token, 'hex'),
        Buffer.from(createAudioToken(secret, id, entry.controlToken), 'hex'),
      )
    ) {
      throw new RequestError('Fuente de audio no autorizada.', 401);
    }
    return this.authorizeView(id, entry.viewToken);
  }

  subscribe(listener) {
    this.#subscribers.add(listener);
    return () => this.#subscribers.delete(listener);
  }

  retire(id) {
    const entry = this.#entries.get(id);
    return this.#closeEntries(entry ? [entry] : []);
  }

  retain(id) {
    const entry = this.#entries.get(id);

    if (!entry || this.#closed || this.#isExpired(entry)) {
      throw new RequestError('La sesion ya no esta disponible.', 401);
    }

    entry.clients++;
    let released = false;

    return () => {
      if (!released) {
        released = true;
        entry.clients--;
        entry.lastActive = this.#now();
      }
    };
  }

  async prune() {
    const expired = [...this.#entries.values()].filter((entry) => this.#isExpired(entry));
    await this.#closeEntries(expired);
  }

  close() {
    if (!this.#closing) {
      this.#closed = true;
      this.#subscribers.clear();
      this.#closing = this.#closeEntries([...this.#entries.values()]);
    }

    return this.#closing;
  }

  #authorize(id, token, tokenName) {
    const entry = this.#entries.get(id);

    if (
      !entry ||
      this.#closed ||
      this.#isExpired(entry) ||
      typeof token !== 'string' ||
      !/^[a-f0-9]{64}$/.test(token) ||
      !timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(entry[tokenName], 'hex'))
    ) {
      throw new RequestError(
        'Sesion no valida o vencida. Recarga el panel de conexion.',
        401,
      );
    }

    entry.lastActive = this.#now();
    return entry;
  }

  #isExpired(entry) {
    return (
      entry.clients === 0 &&
      !entry.session.keepsFortuneLive &&
      this.#now() - entry.lastActive >= this.#idleTtlMs
    );
  }

  #publish(id, event) {
    for (const listener of this.#subscribers) {
      listener(id, event);
    }
  }

  async #closeEntries(entries) {
    // Se retiran antes de esperar al proveedor: sus eventos tardíos ya no se publican.
    for (const entry of entries) {
      this.#entries.delete(entry.id);
      entry.unsubscribe();
      entry.session.releaseFortune?.();
    }

    const results = await Promise.allSettled(
      entries.map((entry) => Promise.resolve().then(() => entry.session.disconnect())),
    );
    const errors = results
      .filter((result) => result.status === 'rejected')
      .map((result) => result.reason);

    if (errors.length) {
      throw new AggregateError(errors, 'No se pudieron liberar todas las sesiones.');
    }
  }
}

export function createSessionRegistry(options) {
  return new SessionRegistry(options);
}
