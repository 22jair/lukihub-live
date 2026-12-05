const MAX_OBSERVED = 80;
const MAX_RECENT_MESSAGES = 512;

export const DEMO_EMOTE = { creatorId: 'demo', id: 'demo', username: '', image: '' };

// Discovery and duplicate filtering are scoped to this account's runtime.
export class EmoteSession {
  #observed = new Map();
  #recent = new Set();

  get catalog() {
    return [...this.#observed.values()].reverse();
  }

  receive({ creatorId, username, roomId, messageId, emotes }, discover) {
    const fresh = [];
    for (const emote of emotes) {
      const delivery = roomId && messageId && `${roomId}:${messageId}:${emote.id}`;
      if (delivery && this.#recent.has(delivery)) {
        continue;
      }
      if (delivery) {
        this.#recent.add(delivery);
        if (this.#recent.size > MAX_RECENT_MESSAGES) {
          this.#recent.delete(this.#recent.values().next().value);
        }
      }

      if (discover) {
        this.#remember(creatorId, username, emote);
      }
      fresh.push(emote.id);
    }

    return fresh.length ? { type: 'audio-emotes', creatorId, ids: fresh } : null;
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
