import { allowsAudience } from '../../shared/live-audience.mjs';

const MAX_PENDING = 4;
const MAX_WAIT_MS = 8000;
const MAX_CLIP_MS = 8000;
const MAX_RECENT_DELIVERIES = 512;

export function createPlayback({ audio, resolveClip, onState, onTrace, now = Date.now }) {
  let rules = new Map();
  const lastPlayed = new Map();
  const recentDeliveries = new Set();
  const queue = [];
  let playing;
  let retry;

  function track(clip, stage, outcome) {
    if (clip?.trace) onTrace?.(clip.trace, stage, outcome);
  }

  function discardPending(outcome) {
    for (const clip of queue) track(clip, 'queue', outcome);
    queue.length = 0;
  }

  function stop() {
    discardPending('cancelled');
    track(retry?.clip, 'playback', 'cancelled');
    retry = undefined;
    track(playing?.clip, 'playback', 'cancelled');
    playing?.finish(false);
  }

  function setRules(items) {
    stop();
    rules = new Map(items.map((rule) => [`${rule.creatorId}:${rule.emoteId}`, rule]));
    for (const key of lastPlayed.keys()) {
      if (!rules.has(key)) lastPlayed.delete(key);
    }
  }

  function enqueue({ creatorId, ids, test, audience, deliveryId }) {
    const delivery = deliveryId && `${creatorId}:${deliveryId}`;
    if (delivery && recentDeliveries.has(delivery)) return 'duplicate';
    const matches = ids.map((id) => rules.get(`${creatorId}:${id}`)).filter(Boolean);
    if (!matches.length) return 'unassigned';
    const enabled = matches.filter((rule) => rule.enabled || test);
    if (!enabled.length) return 'paused';
    const allowed = enabled.filter(
      (rule) => test || creatorId === 'demo' || allowsAudience(rule, audience),
    );
    if (!allowed.length) return 'restricted';
    const rule = allowed.find((candidate) => candidate.volume > 0);
    if (!rule) return 'muted';
    const key = `${creatorId}:${rule.emoteId}`;
    const started = now();
    if (!test && started - (lastPlayed.get(key) ?? -Infinity) < rule.cooldown * 1000)
      return 'cooldown';
    if (!test) lastPlayed.set(key, started);
    if (delivery) {
      recentDeliveries.add(delivery);
      if (recentDeliveries.size > MAX_RECENT_DELIVERIES)
        recentDeliveries.delete(recentDeliveries.values().next().value);
    }
    add({ rule, expires: started + MAX_WAIT_MS });
    return 'queued';
  }

  function next() {
    if (retry?.clip.expires <= now()) {
      track(retry.clip, 'playback', 'expired');
      retry = undefined;
    }
    if (playing || retry) return;
    while (queue[0]?.expires <= now()) track(queue.shift(), 'queue', 'expired');
    const clip = queue.shift();
    if (clip) void play(clip);
  }

  function add(clip) {
    if (queue.length === MAX_PENDING) track(queue.shift(), 'queue', 'replaced');
    queue.push(clip);
    track(clip, 'queue', 'queued');
    next();
  }

  function enqueuePreview(path, trace) {
    add({ rule: { path, volume: 100 }, expires: now() + MAX_WAIT_MS, trace });
  }

  async function play(clip, existingUrl) {
    const controller = new AbortController();
    let timer = setTimeout(() => fail(), MAX_WAIT_MS);
    let url = existingUrl;
    const state = { finish, clip };
    playing = state;

    function finish(advance = true) {
      if (playing !== state) return;
      playing = undefined;
      clearTimeout(timer);
      controller.abort();
      audio.removeEventListener('ended', finish);
      audio.removeEventListener('error', fail);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      if (advance) next();
    }

    function fail(error) {
      if (playing !== state) return;
      if (error?.name === 'NotAllowedError' && clip.expires > now()) {
        retry = { clip, url };
        discardPending('blocked');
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
      url ??= await resolveClip(clip.rule.path, controller.signal);
      if (playing !== state) return;
      if (clip.expires <= now()) {
        track(clip, 'playback', 'expired');
        finish();
        return;
      }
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
    const { clip, url } = retry;
    retry = undefined;
    void play({ ...clip, expires: now() + MAX_WAIT_MS }, url);
    return true;
  }

  return { enqueue, enqueuePreview, setRules, stop, retryPlayback };
}
