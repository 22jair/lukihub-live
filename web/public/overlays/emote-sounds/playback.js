const MAX_PENDING = 4;
const MAX_WAIT_MS = 8000;
const MAX_CLIP_MS = 8000;
const MAX_RECENT_DELIVERIES = 512;

function allowsAudience(rule, audience) {
  const moderator = audience?.moderator === true;
  const subscriber = audience?.subscriber === true;
  const fan =
    Number.isInteger(rule.minimumFanLevel) &&
    rule.minimumFanLevel > 0 &&
    Number.isInteger(audience?.fanLevel) &&
    audience.fanLevel >= rule.minimumFanLevel;

  switch (rule.audience) {
    case 'public':
      return true;
    case 'moderators':
      return moderator;
    case 'subscribers':
      return subscriber;
    case 'fan_club':
      return fan;
    case 'moderators_and_fan_club':
      return moderator || fan;
    case 'subscribers_and_fan_club':
      return subscriber || fan;
    case 'moderators_and_subscribers_and_fan_club':
      return moderator || subscriber || fan;
    case undefined:
    case 'moderators_and_subscribers':
      return moderator || subscriber;
    default:
      return false;
  }
}

export function createPlayback({ audio, resolveClip, onState, now = Date.now }) {
  let rules = new Map();
  const lastPlayed = new Map();
  const recentDeliveries = new Set();
  const queue = [];
  let playing;
  let retry;

  function stop() {
    queue.length = 0;
    retry = undefined;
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
    if (queue.length === MAX_PENDING) queue.shift();
    queue.push({ rule, expires: started + MAX_WAIT_MS });
    next();
    return 'queued';
  }

  function next() {
    if (retry?.clip.expires <= now()) retry = undefined;
    if (playing || retry) return;
    while (queue[0]?.expires <= now()) queue.shift();
    const clip = queue.shift();
    if (clip) void play(clip);
  }

  async function play(clip, existingUrl) {
    const controller = new AbortController();
    let timer = setTimeout(() => fail(), MAX_WAIT_MS);
    let url = existingUrl;
    const state = { finish };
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
        queue.length = 0;
        onState('blocked');
        finish(false);
      } else {
        onState(url ? 'error' : 'load-error');
        finish();
      }
    }

    audio.addEventListener('ended', finish);
    audio.addEventListener('error', fail);
    try {
      url ??= await resolveClip(clip.rule.path, controller.signal);
      if (playing !== state) return;
      if (clip.expires <= now()) {
        finish();
        return;
      }
      audio.src = url;
      audio.volume = clip.rule.volume / 100;
      await audio.play();
      if (playing !== state) return;
      clearTimeout(timer);
      timer = setTimeout(finish, MAX_CLIP_MS);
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

  return { enqueue, setRules, stop, retryPlayback };
}
