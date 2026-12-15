import { allowsAudience } from '../../shared/live-audience.mjs';

const MAX_PENDING = 50;
const MAX_LOAD_MS = 30000;
const MAX_CLIP_MS = 8000;
const MAX_RECENT_DELIVERIES = 512;
const MAX_GIFT_COUNT = 10000;

export function createPlayback({
  audio,
  resolveClip,
  prepareVoice,
  releaseVoice,
  onState,
  onTrace,
  now = Date.now,
}) {
  let rules = new Map();
  const lastPlayed = new Map();
  const recentDeliveries = new Map();
  const acceptedStreaks = new Map();
  const queue = [];
  let playing;
  let retry;

  function track(clip, stage, outcome) {
    if (clip?.trace) onTrace?.(clip.trace, stage, outcome);
  }

  function discardPending(outcome) {
    for (const clip of queue) {
      clip.controller?.abort();
      if (clip.prepared)
        void clip.prepared.then(
          (url) => releaseVoice?.(url),
          () => {},
        );
      track(clip, 'queue', outcome);
    }
    queue.length = 0;
  }

  function stop() {
    acceptedStreaks.clear();
    cancelPlayback();
  }

  function cancelPlayback() {
    discardPending('cancelled');
    track(retry?.clip, 'playback', 'cancelled');
    if (retry?.clip.prepared)
      void retry.clip.prepared.then(
        (url) => releaseVoice?.(url),
        () => {},
      );
    retry = undefined;
    track(playing?.clip, 'playback', 'cancelled');
    playing?.finish(false);
  }

  function ruleKey(rule) {
    return rule.giftId ? `gift:${rule.giftId}` : `${rule.creatorId}:${rule.emoteId}`;
  }

  function setRules(items, giftItems = []) {
    cancelPlayback();
    rules = new Map([...items, ...giftItems].map((rule) => [ruleKey(rule), rule]));
    for (const [streak, key] of acceptedStreaks) {
      const rule = rules.get(key);
      if (!rule?.enabled || rule.volume <= 0) acceptedStreaks.delete(streak);
    }
    for (const key of lastPlayed.keys()) {
      if (!rules.has(key)) lastPlayed.delete(key);
    }
  }

  function remember(entries, key, value = true) {
    entries.delete(key);
    entries.set(key, value);
    if (entries.size > MAX_RECENT_DELIVERIES) entries.delete(entries.keys().next().value);
  }

  function enqueue({
    creatorId,
    ids,
    giftId,
    count = 1,
    streakId,
    test,
    audience,
    deliveryId,
  }) {
    const delivery = deliveryId && `${giftId ? 'gift' : creatorId}:${deliveryId}`;
    if (delivery && recentDeliveries.has(delivery)) return 'duplicate';
    const repetitions = giftId && !test ? count : 1;
    if (
      !Number.isSafeInteger(repetitions) ||
      repetitions < 1 ||
      repetitions > MAX_GIFT_COUNT
    )
      return 'invalid';
    const keys = giftId ? [`gift:${giftId}`] : ids.map((id) => `${creatorId}:${id}`);
    const matches = keys.map((key) => rules.get(key)).filter(Boolean);
    if (!matches.length) return 'unassigned';
    const enabled = matches.filter((rule) => rule.enabled || test);
    if (!enabled.length) return 'paused';
    const allowed = enabled.filter(
      (rule) => test || creatorId === 'demo' || allowsAudience(rule, audience),
    );
    if (!allowed.length) return 'restricted';
    const rule = allowed.find((candidate) => candidate.volume > 0);
    if (!rule) return 'muted';
    const key = ruleKey(rule);
    const streak = giftId && streakId && `${giftId}:${streakId}`;
    const continuingStreak = streak && acceptedStreaks.has(streak);
    const started = now();
    if (
      !test &&
      !continuingStreak &&
      started - (lastPlayed.get(key) ?? -Infinity) < rule.cooldown * 1000
    )
      return 'cooldown';
    let queued = 0;
    while (queued < repetitions && add({ rule })) queued++;
    if (!queued) return 'full';
    if (!test) lastPlayed.set(key, started);
    if (delivery) remember(recentDeliveries, delivery);
    if (streak && !test) remember(acceptedStreaks, streak, key);
    return queued < repetitions ? 'partial' : 'queued';
  }

  function next() {
    if (playing || retry) return;
    const clip = queue.shift();
    if (clip) void play(clip);
  }

  function add(clip) {
    if (queue.length >= MAX_PENDING) {
      track(clip, 'queue', 'full');
      return false;
    }
    queue.push(clip);
    track(clip, 'queue', 'queued');
    next();
    return true;
  }

  function enqueuePreview(path, trace) {
    if (queue.length >= MAX_PENDING) {
      track({ trace }, 'queue', 'full');
      return false;
    }
    const controller = new AbortController();
    const clip = { rule: { path, volume: 100 }, trace, controller };
    if (prepareVoice) {
      clip.prepared = prepareVoice(path, controller.signal);
      // A failed request is handled when this clip reaches the player.
      void clip.prepared.catch(() => {});
    }
    return add(clip);
  }

  async function play(clip) {
    const controller = new AbortController();
    let timer = clip.prepared ? undefined : setTimeout(() => fail(), MAX_LOAD_MS);
    let url;
    let retainVoice = false;
    const state = { finish, clip };
    playing = state;

    function finish(advance = true) {
      if (playing !== state) return;
      playing = undefined;
      clearTimeout(timer);
      controller.abort();
      clip.controller?.abort();
      if (clip.prepared && !retainVoice)
        void clip.prepared.then(
          (preparedUrl) => releaseVoice?.(preparedUrl),
          () => {},
        );
      audio.removeEventListener('ended', finish);
      audio.removeEventListener('error', fail);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      if (advance) next();
    }

    function fail(error) {
      if (playing !== state) return;
      if (error?.name === 'NotAllowedError') {
        retainVoice = true;
        retry = { clip };
        track(clip, 'playback', 'blocked');
        onState('blocked');
        finish(false);
      } else {
        const outcome = url ? 'error' : 'load-error';
        track(clip, 'playback', outcome);
        onState(outcome);
        finish();
      }
    }

    audio.addEventListener('ended', finish);
    audio.addEventListener('error', fail);
    try {
      url = clip.prepared
        ? await clip.prepared
        : await resolveClip(clip.rule.path, controller.signal);
      if (playing !== state) return;
      audio.src = url;
      audio.volume = clip.rule.volume / 100;
      await audio.play();
      if (playing !== state) return;
      clearTimeout(timer);
      timer = setTimeout(finish, MAX_CLIP_MS);
      track(clip, 'playback', 'started');
      onState('playing');
    } catch (error) {
      fail(error);
    }
  }

  function retryPlayback() {
    if (!retry) return false;
    const { clip } = retry;
    retry = undefined;
    void play(clip);
    return true;
  }

  return { enqueue, enqueuePreview, setRules, stop, retryPlayback };
}
