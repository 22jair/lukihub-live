import { createGiftNormalizer } from './normalize-gift.mjs';
import { normalizeEmoteMessage, readRoomCreator } from '../emotes/normalize-emote.mjs';

function createProvider(sdk, username, signApiKey) {
  const Provider = sdk.TikTokLiveConnection ?? sdk.WebcastPushConnection;

  if (!Provider) {
    throw new Error('Version de conector incompatible.');
  }

  return new Provider(username, {
    processInitialData: false,
    enableExtendedGiftInfo: false,
    ...(signApiKey ? { signApiKey } : {}),
  });
}

function readEventNames(sdk) {
  return {
    gift: sdk.WebcastEvent?.GIFT ?? 'gift',
    emote: sdk.WebcastEvent?.EMOTE ?? 'emote',
    chat: sdk.WebcastEvent?.CHAT ?? 'chat',
    disconnected: sdk.ControlEvent?.DISCONNECTED ?? 'disconnected',
    error: sdk.ControlEvent?.ERROR ?? 'error',
    ended: sdk.WebcastEvent?.STREAM_END ?? 'streamEnd',
  };
}

function ignoreLateProviderError() {
  // EventEmitter puede emitir errores antes de suscribirse o despues del cierre.
}

class TikTokConnector {
  #provider;
  #subscribers = new Set();
  #normalizeGift = createGiftNormalizer();
  #listeners;

  constructor(provider, events) {
    this.#provider = provider;
    this.#listeners = this.#createListeners(events);

    provider.on('error', ignoreLateProviderError);

    for (const [event, handler] of this.#listeners) {
      provider.on(event, handler);
    }
  }

  subscribe(handlers) {
    this.#subscribers.add(handlers);

    return () => this.#subscribers.delete(handlers);
  }

  async connect() {
    const state = await this.#provider.connect();
    return { creatorId: readRoomCreator(state), roomId: state?.roomId };
  }

  async disconnect() {
    this.#subscribers.clear();

    try {
      await this.#provider.disconnect();
    } finally {
      this.#removeListeners();
    }
  }

  #createListeners(events) {
    return [
      [events.gift, (event) => this.#handleGift(event)],
      [events.emote, (event) => this.#handleEmote(event, 'emote')],
      [events.chat, (event) => this.#handleEmote(event, 'chat')],
      [events.disconnected, () => this.#notify('disconnected')],
      [events.error, () => this.#notify('error')],
      [events.ended, () => this.#notify('ended')],
    ];
  }

  #handleGift(event) {
    const gift = this.#normalizeGift(event);

    if (gift) {
      this.#notify('gift', gift);
    }
  }

  #handleEmote(event, kind) {
    const message = normalizeEmoteMessage(event, kind);
    if (message) {
      this.#notify('emotes', message);
    }
  }

  #notify(name, value) {
    for (const subscriber of this.#subscribers) {
      subscriber[name]?.(value);
    }
  }

  #removeListeners() {
    for (const [event, handler] of this.#listeners) {
      this.#provider.off(event, handler);
    }
  }
}

export function createTikTokConnectorFactory({
  signApiKey = '',
  loadSdk = () => import('tiktok-live-connector'),
} = {}) {
  return async function createConnector(username) {
    const sdk = await loadSdk();
    const provider = createProvider(sdk, username, signApiKey);
    const events = readEventNames(sdk);

    return new TikTokConnector(provider, events);
  };
}
