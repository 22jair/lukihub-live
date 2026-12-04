(() => {
  'use strict';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function parallel(tasks) {
    const results = await Promise.allSettled(tasks);
    const failure = results.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
    return results.map(result => result.value);
  }
  function createEffects(layer) {
    async function animate(node, frames, options) {
      const animation = node.animate(frames, { ...options, duration: reducedMotion ? 1 : options.duration, delay: reducedMotion ? 0 : (options.delay || 0) });
      try { await animation.finished; } finally { animation.cancel(); }
    }
    function particle(className, x, y) {
      const node = document.createElement('span');
      node.className = className;
      node.style.left = `${x}px`; node.style.top = `${y}px`;
      layer.append(node); return node;
    }
    async function ring(profile, { className = 'event-ring', duration = 1600, start = .85, middle = 1.2, end = 1.7, opacity = .85 } = {}) {
      const node = particle(className, profile.x, profile.y);
      try { await animate(node, [
        { transform: `translate(-50%,-50%) scale(${start})`, opacity: 0 },
        { transform: `translate(-50%,-50%) scale(${middle})`, opacity, offset: .3 },
        { transform: `translate(-50%,-50%) scale(${end})`, opacity: 0 }
      ], { duration, easing: 'ease-out' }); } finally { node.remove(); }
    }
    async function snow(profile, { count = 40, className = 'event-snowflake', crystalClass, left = 12, spread = 336, floor = 480, floorSpread = 65, duration = 2800, variation = 1300, crest = -35, crestSpread = 70 } = {}) {
      await parallel(Array.from({ length: reducedMotion ? 0 : count }, (_, i) => {
        const node = particle(className, profile.x, profile.y);
        const size = 2 + Math.random() * 3;
        node.style.width = node.style.height = `${size}px`;
        if (crystalClass && i % 4 === 0) { node.textContent = '\u2744'; node.classList.add(crystalClass); }
        const dx = left + Math.random() * spread - profile.x;
        const dy = floor + Math.random() * floorSpread - profile.y;
        return animate(node, [
          { transform: 'translate(0,0)', opacity: 0 },
          { transform: `translate(${dx * .4}px,${crest - Math.random() * crestSpread}px)`, opacity: .9, offset: .24 },
          { transform: `translate(${dx}px,${dy}px)`, opacity: 0 }
        ], { duration: duration + Math.random() * variation, delay: i * 16, easing: 'ease-in-out' }).finally(() => node.remove());
      }));
    }
    return { animate, particle, ring, snow, parallel, reducedMotion };
  }
  function createController({ scene, api, profiles = [{}], cards = [], layer, message, actions, handlers, messages, busyClass, delayBefore = 0, delayAfter = 850 }) {
    let busy = false;
    const subscribers = new Set();
    const notify = () => subscribers.forEach(callback => callback(busy));
    async function execute(action, index = 0) {
      if (busy || !Object.hasOwn(actions, action) || !Number.isInteger(index) || !profiles[index]) return false;
      busy = true;
      try {
        api.pause(); api.highlight(index); scene.classList.add(busyClass); notify();
        const profile = profiles[index], card = cards[index];
        message.textContent = messages[action](profile);
        message.classList.add('visible');
        await wait(reducedMotion ? 0 : delayBefore);
        await handlers[action]({ profile, card, button: card?.querySelector('button'), index });
        await wait(reducedMotion ? 500 : delayAfter);
        return true;
      } finally {
        layer.replaceChildren(); scene.classList.remove(busyClass); message.classList.remove('visible');
        busy = false;
        try { api.resume(); } finally { notify(); }
      }
    }
    return {
      execute,
      get busy() { return busy; },
      subscribe(callback) { subscribers.add(callback); callback(busy); return () => subscribers.delete(callback); }
    };
  }
  window.OverlayEffects = Object.freeze({ createEffects, createController });
})();
