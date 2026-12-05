const MAX_OBSERVED = 80;

export const DEMO_EMOTE = { creatorId: 'demo', id: 'demo', username: '', image: '' };

// Discovery is scoped to this account's runtime.
export class EmoteSession {
  #observed = new Map();

  get catalog() {
    return [...this.#observed.values()].reverse();
  }

  receive(
    { creatorId, username, roomId, messageId, audience, emotes },
    { discover, play },
  ) {
    if (discover) {
      for (const emote of emotes) {
        this.#remember(creatorId, username, emote);
      }
    }

    if (!play) {
      return null;
    }

    const {
      moderator = false,
      subscriber = false,
      fanLevel = 0,
      fanClubAnchorId,
      scopedFanLevel = 0,
    } = audience ?? {};
    return {
      type: 'audio-live-emotes',
      creatorId,
      ids: emotes.map((emote) => emote.id),
      deliveryId: roomId && messageId ? `${roomId}:${messageId}` : '',
      audience: {
        moderator,
        subscriber,
        fanLevel:
          fanClubAnchorId === creatorId ? Math.max(fanLevel, scopedFanLevel) : fanLevel,
      },
    };
  }

  #remember(creatorId, username, emote) {
    const key = `${creatorId}:${emote.id}`;
    const previous = this.#observed.get(key);
    this.#observed.delete(key);
    this.#observed.set(key, {
      ...emote,
      creatorId,
      username,
      image: emote.image || previous?.image || '',
    });
    if (this.#observed.size > MAX_OBSERVED) {
      this.#observed.delete(this.#observed.keys().next().value);
    }
  }
}
