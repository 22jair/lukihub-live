import { createGiftNormalizer } from './normalize-gift.mjs';
import { normalizeChatComment } from './normalize-chat.mjs';
import {
  normalizeEmoteMessage,
  readLiveProfileCreator,
  readRoomCreator,
} from '../emotes/normalize-emote.mjs';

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
  #username;
  #subscribers = new Set();
  #normalizeGift = createGiftNormalizer();
  #normalizeFortuneGift = createGiftNormalizer({ incremental: true });
  #listeners;
  #catalog;
  #catalogRequest;

  constructor(provider, events, username) {
    this.#provider = provider;
    this.#username = username;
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
    if (
      [...this.#subscribers].some(
        (listener) => listener.fortuneGift && listener.wantsFortuneGifts?.() !== false,
      )
    ) {
      void this.getGiftCatalog().catch(() => {
        // Los metadatos son opcionales; el panel permite volver a cargarlos.
      });
    }
    const roomId = state?.roomId ?? this.#provider.roomId;
    const roomInfo = state?.roomInfo ?? this.#provider.roomInfo;
    const creatorId =
      readRoomCreator({ roomInfo }) || (await this.#readCreatorFromProfile(roomId));
    return { creatorId, roomId };
  }

  async #readCreatorFromProfile(roomId) {
    const client = this.#provider.webClient;
    if (!roomId || !client?.getJsonObjectFromTikTokApi) {
      return '';
    }

    try {
      const profile = await client.getJsonObjectFromTikTokApi(
        'api-live/user/room/',
        { uniqueId: this.#username, sourceType: '54' },
        false,
        { timeout: { request: 3000 }, retry: { limit: 0 } },
      );
      return readLiveProfileCreator(profile, roomId, this.#username);
    } catch {
      // El perfil es complementario. Una falla no debe interrumpir los regalos.
      return '';
    }
  }

  async getGiftCatalog() {
    if (!this.#catalogRequest) {
      this.#catalogRequest = this.#loadGiftCatalog()
        .then((gifts) => {
          this.#catalog = gifts;
          return gifts;
        })
        .catch((error) => {
          this.#catalogRequest = undefined;
          throw error;
        });
    }
    return this.#catalogRequest;
  }

  async #loadGiftCatalog() {
    const fetchGifts =
      this.#provider.fetchAvailableGifts ?? this.#provider.getAvailableGifts;
    const available = this.#provider.availableGifts;
    if (!Array.isArray(available) && typeof fetchGifts !== 'function') {
      throw new Error('El conector no permite consultar los regalos.');
    }
    const result = Array.isArray(available)
      ? available
      : await fetchGifts.call(this.#provider);
    const gifts = Array.isArray(result)
      ? result
      : (result?.gifts ?? result?.data?.gifts ?? []);
    return gifts
      .filter((gift) => gift?.id != null && gift.name)
      .map((gift) => ({
        id: String(gift.id),
        name: String(gift.name).slice(0, 80),
        coins: Number(gift.diamond_count ?? gift.diamondCount ?? 0),
      }))
      .filter(
        (gift) =>
          /^[0-9]{1,20}$/.test(gift.id) && Number.isFinite(gift.coins) && gift.coins >= 0,
      )
      .sort((a, b) => a.coins - b.coins || a.name.localeCompare(b.name));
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
      [events.chat, (event) => this.#handleChat(event)],
      [events.disconnected, () => this.#notify('disconnected')],
      [
        events.error,
        (error) => {
          // El SDK también emite este aviso al rechazar la consulta opcional.
          if (error?.info === 'Failed to fetch room gifts.') {
            return;
          }
          this.#notify('error');
        },
      ],
      [events.ended, () => this.#notify('ended')],
    ];
  }

  #handleGift(event) {
    const fortuneGift = this.#normalizeFortuneGift(event);
    if (fortuneGift) {
      const metadata = this.#catalog?.find((gift) => gift.id === fortuneGift.giftId);
      if (metadata) {
        fortuneGift.name = metadata.name;
      }
      this.#notify('fortuneGift', fortuneGift);
    }
    const gift = this.#normalizeGift(event);

    if (gift) {
      this.#notify('gift', gift);
    }
  }

  #handleEmote(event, kind) {
    let message;
    for (const listener of this.#subscribers) {
      if (!listener.emotes || listener.wantsEmotes?.() === false) {
        continue;
      }
      message ??= normalizeEmoteMessage(event, kind);
      if (!message) {
        return;
      }
      listener.emotes(message);
    }
  }

  #handleChat(event) {
    this.#handleEmote(event, 'chat');
    let comment;
    for (const listener of this.#subscribers) {
      if (!listener.chat || listener.wantsChat?.() === false) {
        continue;
      }
      comment ??= normalizeChatComment(event);
      if (!comment) {
        return;
      }
      listener.chat(comment);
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

    return new TikTokConnector(provider, events, username);
  };
}
