import { FortuneQueue } from '../../../web/public/overlays/fortune-cookie/queue.mjs';
import { randomUUID } from 'node:crypto';
import {
  voiceCommandPrefix,
  getVoiceByCommand,
  traceVoice,
} from '../../../web/public/shared/chat-voices.mjs';
import { allowsAudience } from '../../../web/public/shared/live-audience.mjs';
import { RequestError } from '../errors.mjs';
import { DEMO_EMOTE, EmoteSession } from '../emotes/emote-session.mjs';
import { scopeViewerAudience } from '../tiktok/viewer-audience.mjs';

const EMOTE_SYNC_LEASE_MS = 25_000;
const MAX_CONNECTING_GIFT_AUDIO = 50;

function parseUsername(input) {
  const username = String(input ?? '')
    .trim()
    .replace(/^@/, '');

  if (!/^[a-zA-Z0-9_.]{1,32}$/.test(username)) {
    throw new RequestError('Ingresa un usuario de TikTok valido.', 400);
  }

  return username;
}

function createConnectionAttempt(username) {
  return {
    id: randomUUID(),
    username,
    connecting: true,
    finished: false,
    connector: null,
    unsubscribe: null,
    closing: null,
    pendingGiftAudio: [],
  };
}

/** Una sesion posee el estado y los recursos de un solo streamer. */
class LiveSession {
  #createConnector;
  #fortune;
  #fortuneSubscription;
  #subscribers = new Set();
  #currentAttempt = null;
  #jarGifts = new Map();
  #emotes = new EmoteSession();
  #emoteSync = null;
  #hasAudioSource;
  #hasChatSource;
  #onEnded;
  #onDisconnect;
  #chatAudience = null;
  #now;
  #status = {
    type: 'status',
    state: 'disconnected',
    username: '',
  };

  constructor({
    createConnector,
    hasAudioSource = () => false,
    hasChatSource = () => false,
    onEnded = () => undefined,
    onDisconnect = () => undefined,
    now = Date.now,
  }) {
    this.#createConnector = createConnector;
    this.#hasAudioSource = hasAudioSource;
    this.#hasChatSource = hasChatSource;
    this.#onEnded = onEnded;
    this.#onDisconnect = onDisconnect;
    this.#now = now;
    this.attachFortune(new FortuneQueue({ now }));
  }

  get keepsFortuneLive() {
    const state = this.#fortune.state;
    return Boolean(
      (this.#fortune.enabled && this.#status.state === 'connected') ||
      state.active ||
      state.pending,
    );
  }

  get fortune() {
    return this.#fortune;
  }

  attachFortune(queue) {
    this.releaseFortune();
    this.#fortune = queue;
    this.#fortuneSubscription = queue.subscribe((state) => this.#publish(state));
  }

  releaseFortune() {
    this.#fortuneSubscription?.();
    this.#fortuneSubscription = null;
  }

  get status() {
    return { ...this.#status };
  }

  get jarState() {
    return {
      type: 'jar-state',
      gifts: [...this.#jarGifts.values()].map((gift) => ({ ...gift })),
    };
  }

  startEmoteSync(id) {
    if (this.#status.state !== 'connected') {
      throw new RequestError('Conecta un LIVE de TikTok antes de sincronizar.', 409);
    }
    if (!this.#currentAttempt?.creatorId) {
      throw new RequestError(
        'El LIVE está conectado, pero TikTok no devolvió el ID del creador. Reconecta el LIVE e intenta de nuevo.',
        409,
      );
    }
    this.#emoteSync = { id, expiresAt: this.#now() + EMOTE_SYNC_LEASE_MS };
  }

  readEmoteCatalog(id, stop = false) {
    const ownedSync = Boolean(id && this.#emoteSync?.id === id);
    if (ownedSync && stop) {
      this.#pauseEmoteSync();
    } else if (ownedSync && this.#isDiscovering()) {
      this.#emoteSync.expiresAt = this.#now() + EMOTE_SYNC_LEASE_MS;
    }
    return {
      observed: ownedSync ? this.#emotes.catalog : [],
      syncing: ownedSync && this.#isDiscovering(),
      creatorIdentified: Boolean(this.#currentAttempt?.creatorId),
      status: this.status,
    };
  }

  #isDiscovering() {
    return this.#now() < (this.#emoteSync?.expiresAt ?? 0);
  }

  #pauseEmoteSync() {
    if (this.#emoteSync) {
      this.#emoteSync.expiresAt = 0;
    }
  }

  notifyAudioRulesChanged() {
    this.#publish({ type: 'audio-rules-changed' });
  }

  setChatAudience(rule, revision, voiceRules = {}) {
    if (this.#chatAudience && revision <= this.#chatAudience.revision) {
      return;
    }
    const wasConfigured = this.#chatAudience !== null;
    this.#chatAudience = {
      rule,
      revision,
      voiceRules,
    };
    if (wasConfigured) {
      this.#publish({ type: 'chat-audience-changed' });
    }
  }

  testAudio(creatorId, emoteId) {
    this.#publish({
      type: 'audio-emotes',
      creatorId,
      ids: [emoteId],
      test: true,
    });
  }

  testGiftAudio(giftId) {
    this.#publish({ type: 'audio-gift', giftId, test: true });
  }

  testChatVoice(clipId, traceId) {
    this.#publish({ type: 'audio-voice-preview', clipId, traceId });
  }

  simulateEmote() {
    this.#publish({
      type: 'audio-emotes',
      creatorId: DEMO_EMOTE.creatorId,
      ids: [DEMO_EMOTE.id],
    });
  }

  clearJar() {
    this.#jarGifts.clear();
    const state = this.jarState;
    this.#publish(state);
    return state;
  }

  subscribe(listener) {
    this.#subscribers.add(listener);

    return () => this.#subscribers.delete(listener);
  }

  async connect(input) {
    const username = parseUsername(input);
    this.#assertConnectionAvailable();

    const previousAttempt = this.#currentAttempt;
    const attempt = createConnectionAttempt(username);
    this.#currentAttempt = attempt;
    this.#setStatus('connecting', username);

    try {
      if (previousAttempt) {
        Promise.resolve(this.#onDisconnect(previousAttempt.id)).catch((error) =>
          console.error('No se pudo cancelar la cola de voz al cambiar el LIVE.', error),
        );
      }
      await this.#releaseAttempt(previousAttempt);
      await this.#connectAttempt(attempt);
    } catch (error) {
      await this.#handleConnectionFailure(attempt, error);
    } finally {
      attempt.connecting = false;
    }
  }

  async disconnect() {
    const previousAttempt = this.#currentAttempt;
    this.#currentAttempt = null;
    this.#setStatus('disconnected', '');
    if (previousAttempt) {
      Promise.resolve(this.#onDisconnect(previousAttempt.id)).catch((error) =>
        console.error(
          'No se pudo cancelar la cola de voz al desconectar el LIVE.',
          error,
        ),
      );
    }

    await this.#releaseAttempt(previousAttempt);
  }

  simulate() {
    const gift = {
      type: 'gift',
      id: randomUUID(),
      user: 'Prueba',
      giftId: 'demo',
      name: 'Regalo de prueba',
      count: 1,
    };

    this.#publish(gift);

    return gift;
  }

  #assertConnectionAvailable() {
    if (this.#currentAttempt?.connecting) {
      throw new RequestError('Ya hay una conexion en curso.', 409);
    }
  }

  #isCurrentAttempt(attempt) {
    return this.#currentAttempt === attempt;
  }

  async #connectAttempt(attempt) {
    if (!this.#isCurrentAttempt(attempt)) {
      return;
    }

    attempt.connector = await this.#createConnector(attempt.username);

    if (!this.#isCurrentAttempt(attempt)) {
      await this.#releaseAttempt(attempt);
      return;
    }

    const handlers = this.#createEventHandlers(attempt);
    attempt.unsubscribe = attempt.connector.subscribe(handlers);
    const room = await attempt.connector.connect();

    if (this.#isCurrentAttempt(attempt) && !attempt.finished) {
      attempt.creatorId = room?.creatorId;
      attempt.roomId = room?.roomId;
      this.#setStatus('connected', attempt.username);
      const pending = attempt.pendingGiftAudio.splice(0);
      for (const { event, audience } of pending) {
        this.#publishGiftAudio(attempt, event, audience);
      }
    }
  }

  #createEventHandlers(attempt) {
    return {
      gift: (event) => {
        if (this.#isCurrentAttempt(attempt) && !attempt.finished) {
          this.#publish(event);
        }
      },
      giftIncrement: (event, audience) =>
        this.#publishGiftIncrement(attempt, event, audience),
      wantsEmotes: () => this.#isDiscovering() || this.#hasAudioSource(),
      emotes: (message) => this.#publishEmotes(attempt, message),
      wantsChat: () => this.#hasChatSource() || this.#hasAudioSource(),
      chat: (message) => this.#publishChat(attempt, message),
      disconnected: () => this.#finishAttempt(attempt, 'disconnected'),
      ended: () => this.#finishAttempt(attempt, 'ended'),
      error: () => this.#reportConnectionError(attempt),
    };
  }

  #publishGiftIncrement(attempt, event, audience) {
    if (!this.#isCurrentAttempt(attempt) || attempt.finished) {
      return;
    }

    this.#fortune.enqueue(event);
    if (!this.#hasAudioSource()) {
      return;
    }

    if (this.#status.state === 'connecting') {
      if (attempt.pendingGiftAudio.length < MAX_CONNECTING_GIFT_AUDIO) {
        attempt.pendingGiftAudio.push({ event, audience });
      } else {
        console.warn('La cola provisional de audio de regalos está llena.');
      }
      return;
    }

    this.#publishGiftAudio(attempt, event, audience);
  }

  #publishGiftAudio(attempt, event, audience) {
    if (
      !this.#isCurrentAttempt(attempt) ||
      attempt.finished ||
      !this.#hasAudioSource() ||
      this.#status.state !== 'connected'
    ) {
      return;
    }

    this.#publish({
      type: 'audio-live-gift',
      giftId: event.giftId,
      count: event.count,
      deliveryId: `${attempt.id}:${event.id}`,
      ...(event.streakId ? { streakId: `${attempt.id}:${event.streakId}` } : {}),
      audience: scopeViewerAudience(audience, attempt.creatorId),
    });
  }

  #publishChat(attempt, { roomId, audience, event }) {
    if (
      !this.#isCurrentAttempt(attempt) ||
      attempt.finished ||
      this.#status.state !== 'connected' ||
      (roomId && attempt.roomId && roomId !== String(attempt.roomId))
    ) {
      return;
    }

    const command = voiceCommandPrefix.exec(event.text)?.[1];
    const isVoiceCommand = Boolean(command);
    const toAudio = isVoiceCommand && this.#hasAudioSource();
    const traceId = isVoiceCommand ? randomUUID() : undefined;
    traceVoice('live', traceId, 'comment', 'received');
    if (!toAudio && !this.#hasChatSource()) {
      traceVoice('live', traceId, 'delivery', 'no-source');
      return;
    }

    const voice = getVoiceByCommand(command);
    const rule = voice
      ? this.#chatAudience?.voiceRules[voice.key]
      : this.#chatAudience?.rule;
    if (
      !rule ||
      !allowsAudience(rule, scopeViewerAudience(audience, attempt.creatorId))
    ) {
      traceVoice('live', traceId, 'audience', rule ? 'denied' : 'missing-settings');
      if (toAudio) {
        this.#publish({
          type: 'audio-voice-diagnostic',
          reason: rule ? 'audience' : 'settings',
          traceId,
        });
      }
      return;
    }
    traceVoice('live', traceId, 'audience', 'allowed');
    if (isVoiceCommand && !toAudio) {
      traceVoice('live', traceId, 'delivery', 'chat-reader');
    }
    this.#publish(
      toAudio
        ? { type: 'audio-voice-live', text: event.text, traceId, attemptId: attempt.id }
        : event,
    );
  }

  #publishEmotes(attempt, message) {
    const discover = this.#isDiscovering();
    const play = this.#hasAudioSource();
    if (
      !this.#isCurrentAttempt(attempt) ||
      attempt.finished ||
      !attempt.creatorId ||
      this.#status.state !== 'connected' ||
      (message.roomId && attempt.roomId && message.roomId !== String(attempt.roomId)) ||
      (!discover && !play)
    ) {
      return;
    }
    const event = this.#emotes.receive(
      {
        ...message,
        roomId: message.roomId || attempt.roomId,
        creatorId: attempt.creatorId,
        username: attempt.username,
      },
      { discover, play },
    );
    if (event) {
      this.#publish(event);
    }
  }

  #finishAttempt(attempt, state) {
    if (!this.#isCurrentAttempt(attempt)) {
      return;
    }

    attempt.finished = true;
    attempt.pendingGiftAudio.length = 0;
    this.#setStatus(state, attempt.username);
    if (state === 'ended') {
      Promise.resolve(this.#onEnded(attempt.id)).catch((error) =>
        console.error('No se pudo cancelar la cola de voz al terminar el LIVE.', error),
      );
    }
  }

  #reportConnectionError(attempt) {
    if (this.#isCurrentAttempt(attempt)) {
      this.#setStatus('error', attempt.username);
    }
  }

  async #handleConnectionFailure(attempt, error) {
    // Un rechazo tardio de un intento cancelado no modifica al intento nuevo.
    if (!this.#isCurrentAttempt(attempt)) {
      await this.#releaseAttempt(attempt);
      return;
    }

    this.#currentAttempt = null;
    this.#setStatus('error', attempt.username);

    try {
      await this.#releaseAttempt(attempt);
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Fallo la conexion y su cierre.');
    }

    throw error;
  }

  #releaseAttempt(attempt) {
    if (!attempt) {
      return Promise.resolve();
    }

    attempt.pendingGiftAudio.length = 0;
    attempt.unsubscribe?.();
    attempt.unsubscribe = null;

    if (!attempt.connector) {
      return Promise.resolve();
    }

    if (!attempt.closing) {
      attempt.closing = Promise.resolve().then(() => {
        return attempt.connector.disconnect();
      });
    }

    return attempt.closing;
  }

  #setStatus(state, username = this.#status.username) {
    if (state !== 'connected') {
      this.#pauseEmoteSync();
    }
    this.#status = { type: 'status', state, username };
    this.#publish(this.#status);
  }

  #publish(event) {
    if (event.type === 'gift') {
      const key = JSON.stringify([event.giftId, event.imageUrl || '']);
      const previous = this.#jarGifts.get(key);
      this.#jarGifts.set(key, {
        giftId: event.giftId,
        name: event.name,
        ...(event.imageUrl ? { imageUrl: event.imageUrl } : {}),
        count: (previous?.count || 0) + event.count,
      });
    }

    for (const listener of this.#subscribers) {
      listener(event);
    }
  }
}

export function createLiveSession(options) {
  return new LiveSession(options);
}
