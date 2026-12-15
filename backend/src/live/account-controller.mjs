import { parseAudienceRule } from '../../../web/public/shared/live-audience.mjs';
import { isVoiceTraceId } from '../../../web/public/shared/chat-voices.mjs';
import { RequestError } from '../errors.mjs';

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const actions = new Set([
  'activate',
  'deactivate',
  'session',
  'chat-session',
  'status',
  'connect',
  'disconnect',
  'simulate',
  'clear',
  'emote-catalog',
  'emote-sync-start',
  'emote-sync-stop',
  'emote-rules-changed',
  'emote-simulate',
  'emote-test',
  'gift-test',
  'gift-rules-changed',
  'voice-preview',
  'fortune-source',
  'fortune-settings',
]);

function expired() {
  const error = new RequestError(
    'La sesion de Live cambio. Inicia sesion de nuevo.',
    401,
  );
  error.code = 'LIVE_SESSION_REPLACED';
  return error;
}

function validateAccount(account) {
  if (
    !account ||
    !uuid.test(account.userId) ||
    !Number.isSafeInteger(account.version) ||
    account.version < 1 ||
    (account.sessionId !== null && !uuid.test(account.sessionId))
  ) {
    throw new RequestError('Cuenta de Live invalida.', 400);
  }
}

/** Una cuenta tiene una identidad de login y una sola sesion de eventos vigente. */
class AccountController {
  #accounts = new Map();
  #sessions;
  #revokeSources;
  #hasAudioSource;

  constructor({ sessions, revokeSources, hasAudioSource = () => false }) {
    this.#sessions = sessions;
    this.#revokeSources = revokeSources;
    this.#hasAudioSource = hasAudioSource;
  }

  async execute({ action, account, username, previousSessionId, payload }) {
    if (!actions.has(action)) {
      throw new RequestError('Accion no encontrada.', 404);
    }
    if (action === 'fortune-source') {
      const { session } = this.#sessions.authorizeView(payload?.session, payload?.token);
      session.fortune.configure(payload.settings, payload.revision);
      return { ready: true };
    }
    validateAccount(account);
    if (previousSessionId != null && !uuid.test(previousSessionId)) {
      throw new RequestError('Sesion anterior invalida.', 400);
    }
    if ((action === 'deactivate') !== (account.sessionId === null)) {
      throw expired();
    }

    const current = await this.#applyIdentity(account, previousSessionId);
    this.#assertCurrent(account.userId, current);
    if (action === 'activate' || action === 'deactivate') {
      return { active: current.sessionId !== null, version: current.version };
    }

    const credentials = this.#credentials(current);
    if (action === 'session') {
      return credentials;
    }
    const { session, chatToken } = this.#sessions.authorizeControl(
      credentials.id,
      credentials.controlToken,
    );
    if (action === 'chat-session') {
      const rule = parseAudienceRule(payload?.audience, payload?.minimumFanLevel);
      const revision = payload?.revision;
      if (!rule || !Number.isSafeInteger(revision) || revision < 0) {
        throw new RequestError('Audiencia de chat no valida.', 400);
      }
      const voiceRules = {};
      if (payload?.voiceRules !== undefined) {
        if (
          !payload.voiceRules ||
          typeof payload.voiceRules !== 'object' ||
          Array.isArray(payload.voiceRules) ||
          Object.keys(payload.voiceRules).length > 128
        ) {
          throw new RequestError('Audiencias de voces no validas.', 400);
        }
        for (const [key, value] of Object.entries(payload.voiceRules)) {
          const parsed = parseAudienceRule(value?.audience, value?.minimumFanLevel);
          if (!/^[a-z][a-z0-9_]{0,63}$/.test(key) || !parsed) {
            throw new RequestError('Audiencias de voces no validas.', 400);
          }
          voiceRules[key] = parsed;
        }
      }
      session.setChatAudience(rule, revision, voiceRules);
      return { id: credentials.id, chatToken };
    }
    if (action === 'fortune-settings') {
      session.fortune.configure(payload?.settings, payload?.revision);
      return { ready: true };
    }
    if (action === 'connect') {
      await session.connect(username);
    } else if (action === 'disconnect') {
      await session.disconnect();
    } else if (action === 'simulate') {
      return session.simulate();
    } else if (action === 'clear') {
      return session.clearJar();
    } else if (action === 'voice-preview') {
      return this.#executeVoicePreview(credentials.id, session, payload);
    } else if (action === 'gift-rules-changed') {
      session.notifyAudioRulesChanged();
      return { audioReady: this.#hasAudioSource(credentials.id) };
    } else if (action === 'gift-test') {
      if (!this.#hasAudioSource(credentials.id)) {
        throw new RequestError('Abre primero tu fuente de audio.', 409);
      }
      if (
        typeof payload?.giftId !== 'string' ||
        !/^[1-9]\d{0,29}$/.test(payload.giftId)
      ) {
        throw new RequestError('Regalo no valido.', 400);
      }
      session.testGiftAudio(payload.giftId);
      return { audioReady: true };
    } else if (action.startsWith('emote-')) {
      return this.#executeEmoteAction(action, credentials.id, session, payload);
    }
    this.#assertCurrent(account.userId, current);
    return session.status;
  }

  #executeVoicePreview(id, session, payload) {
    const audioReady = this.#hasAudioSource(id);
    if (!audioReady) {
      throw new RequestError('Abre primero tu fuente de audio.', 409);
    }
    if (payload === undefined) return { id, audioReady };
    if (
      typeof payload?.clipId !== 'string' ||
      !uuid.test(payload.clipId) ||
      !isVoiceTraceId(payload.traceId)
    ) {
      throw new RequestError('Prueba de audio invalida.', 400);
    }
    session.testChatVoice(payload.clipId, payload.traceId);
    return { audioReady };
  }

  #executeEmoteAction(action, id, session, payload) {
    const audioReady = this.#hasAudioSource(id);
    if (
      action === 'emote-catalog' ||
      action === 'emote-sync-start' ||
      action === 'emote-sync-stop'
    ) {
      const syncId = payload?.syncId;
      if (
        (action !== 'emote-catalog' || syncId !== undefined) &&
        (typeof syncId !== 'string' || !uuid.test(syncId))
      ) {
        throw new RequestError('Sincronizacion no valida.', 400);
      }
      if (action === 'emote-sync-start') {
        session.startEmoteSync(syncId);
      }
      return {
        ...session.readEmoteCatalog(syncId, action === 'emote-sync-stop'),
        audioReady,
      };
    }
    if (action === 'emote-rules-changed') {
      session.notifyAudioRulesChanged();
      return { audioReady };
    }
    if (!audioReady) {
      throw new RequestError('Abre primero tu fuente de audio.', 409);
    }
    if (action === 'emote-simulate') {
      session.simulateEmote();
    } else {
      const { creatorId, emoteId } = payload ?? {};
      if (
        ![creatorId, emoteId].every(
          (value) => typeof value === 'string' && /^(demo|[1-9]\d{0,29})$/.test(value),
        )
      ) {
        throw new RequestError('Emote no valido.', 400);
      }
      session.testAudio(creatorId, emoteId);
    }
    return { audioReady };
  }

  #assertCurrent(userId, current) {
    if (this.#accounts.get(userId) !== current) {
      throw expired();
    }
  }

  async #applyIdentity(account, previousSessionId) {
    const previous = this.#accounts.get(account.userId);
    if (previous && account.version < previous.version) {
      throw expired();
    }
    if (previous && account.version === previous.version) {
      if (previous.sessionId !== account.sessionId) {
        throw expired();
      }
      return previous;
    }

    const current = {
      sessionId: account.sessionId,
      version: account.version,
      credentials: null,
      fortune: previous?.fortune ?? null,
    };
    this.#accounts.set(account.userId, current);
    const retired = new Set(
      [previous?.credentials?.id, previousSessionId].filter(Boolean),
    );
    const results = await Promise.allSettled(
      [...retired].map(async (id) => {
        this.#revokeSources(id);
        await this.#sessions.retire(id);
      }),
    );
    const errors = results.filter((result) => result.status === 'rejected');
    if (errors.length) {
      throw new AggregateError(
        errors.map((result) => result.reason),
        'No se pudo cerrar la conexion anterior.',
      );
    }
    return current;
  }

  #credentials(current) {
    if (!current.sessionId) {
      throw expired();
    }
    if (current.credentials) {
      try {
        this.#sessions.authorizeControl(
          current.credentials.id,
          current.credentials.controlToken,
        );
        return current.credentials;
      } catch (error) {
        if (!(error instanceof RequestError) || error.status !== 401) {
          throw error;
        }
      }
    }
    current.credentials = this.#sessions.create();
    const { session } = this.#sessions.authorizeControl(
      current.credentials.id,
      current.credentials.controlToken,
    );
    if (current.fortune) {
      session.attachFortune(current.fortune);
    } else {
      current.fortune = session.fortune;
    }
    return current.credentials;
  }
}

export function createAccountController(options) {
  return new AccountController(options);
}
