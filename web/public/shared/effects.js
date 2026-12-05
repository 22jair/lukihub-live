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
  window.OverlayEffects = Object.freeze({ parallel, reducedMotion, createController });
})();
