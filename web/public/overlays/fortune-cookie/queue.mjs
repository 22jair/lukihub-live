import { defaultFortuneSettings, parseFortuneSettings } from './model.mjs';
import { createPhraseBag } from './phrase-bag.mjs';

export const FORTUNE_OPEN_MS = 1300;
export const FORTUNE_READ_MS = 20000;

// Una cantidad por persona evita crear miles de objetos para un combo.
export class FortuneQueue {
  #settings = defaultFortuneSettings;
  #revision = -1;
  #people = new Map();
  #waiting = [];
  #pending = 0;
  #active = null;
  #listeners = new Set();
  #bag = createPhraseBag();
  #readers = 0;
  #timer;
  #remaining = 0;
  #deadline = 0;
  #now;
  #timers;
  #id;

  constructor({ now = Date.now, timers = globalThis, id } = {}) {
    this.#now = now;
    this.#timers = timers;
    let sequence = 0;
    this.#id = id ?? (() => String(++sequence));
  }

  get enabled() {
    return this.#settings.gift !== null;
  }

  get state() {
    const remaining = this.#readers
      ? Math.max(0, this.#deadline - this.#now())
      : this.#remaining;
    return {
      type: 'fortune-state',
      active: this.#active
        ? {
            id: this.#active.id,
            user: this.#active.user,
            phrase: this.#active.phrase,
            phase: this.#active.phase,
            remainingMs: remaining,
            deadline: this.#deadline,
          }
        : null,
      pending: this.#pending,
      paused: this.#readers === 0,
    };
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  configure(value, revision = this.#revision + 1) {
    const settings = parseFortuneSettings(value);
    if (!settings || !Number.isSafeInteger(revision) || revision < 0)
      throw new Error('Configuración de galleta no válida.');
    if (revision >= this.#revision) {
      this.#settings = settings;
      this.#revision = revision;
    }
  }

  enqueue(gift) {
    if (
      !this.#settings.gift ||
      (gift.giftId !== this.#settings.gift.id &&
        (typeof gift.name !== 'string' ||
          gift.name.trim().toLowerCase() !==
            this.#settings.gift.name.trim().toLowerCase()))
    )
      return false;
    this.#add(gift.user || 'Participante', gift.count, gift.user || gift.id);
    return true;
  }

  simulate(user, count = 1) {
    const participant = user.trim() || 'Participante';
    this.#add(participant, count, participant);
  }

  #add(user, count, key) {
    if (!Number.isSafeInteger(count) || count < 1 || count > 10000)
      throw new Error('Cantidad de donitas no válida.');
    let person = this.#people.get(key);
    if (!person) {
      person = { user, count: 0 };
      this.#people.set(key, person);
      this.#waiting.push(key);
    }
    person.count += count;
    this.#pending += count;
    this.#next();
    this.#publish();
  }

  retain() {
    this.#readers++;
    if (this.#readers === 1) {
      if (this.#active) this.#schedule(this.#remaining);
      else this.#next();
      this.#publish();
    }
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.#readers--;
      if (this.#readers === 0) {
        this.#remaining = Math.max(0, this.#deadline - this.#now());
        this.#timers.clearTimeout(this.#timer);
        this.#timer = undefined;
      }
    };
  }

  #next() {
    if (!this.#readers || this.#active || !this.#waiting.length) return;
    const key = this.#waiting.shift();
    const person = this.#people.get(key);
    person.count--;
    this.#pending--;
    this.#active = {
      key,
      id: this.#id(),
      user: person.user,
      phrase: this.#bag.next(this.#settings.categories),
      phase: 'opening',
    };
    this.#schedule(FORTUNE_OPEN_MS);
  }

  #schedule(delay) {
    this.#remaining = delay;
    this.#deadline = this.#now() + delay;
    this.#timer = this.#timers.setTimeout(() => {
      this.#timer = undefined;
      if (this.#active.phase === 'opening') {
        this.#active.phase = 'revealed';
        this.#schedule(FORTUNE_READ_MS);
      } else {
        const { key } = this.#active;
        const person = this.#people.get(key);
        if (person.count > 0) this.#waiting.push(key);
        else this.#people.delete(key);
        this.#active = null;
        this.#remaining = 0;
        this.#deadline = 0;
        this.#next();
      }
      this.#publish();
    }, delay);
    this.#timer?.unref?.();
  }

  #publish() {
    for (const listener of this.#listeners) listener(this.state);
  }

  clear() {
    this.#timers.clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#people.clear();
    this.#waiting = [];
    this.#pending = 0;
    this.#active = null;
    this.#remaining = this.#deadline = 0;
    this.#publish();
  }
}
