/* Efectos propios del arbol; el motor y el panel son compartidos. */
(() => {
  'use strict';
  const tree = window.ModTree;
  const scene = document.querySelector('.tree-scene');
  const layer = document.createElement('div');
  layer.className = 'interaction-layer'; layer.setAttribute('aria-hidden', 'true');
  const announcement = document.createElement('div');
  announcement.className = 'event-announcement'; announcement.setAttribute('role', 'status');
  scene.append(layer, announcement);
  const fx = OverlayEffects.createEffects(layer);
  const { animate, particle: dot, ring, reducedMotion } = fx;
  const actions = {
    enter: { title: 'Entra un mod', description: 'Su bolita saluda con un balanceo y un halo suave.' },
    present: { title: '!presente', description: 'Un salto y una estrella de asistencia junto a su foto.' },
    gift: { title: 'Enviar un regalo', description: 'Una lucecita viaja hasta la estrella y la ilumina.' },
    snow: { title: '!nieve', description: 'Una nevada nace de su bolita y cae sobre el arbol.' }
  };
  async function salute(button) {
    await animate(button, [
      { transform: 'translateY(-3px) rotate(0)' },
      { transform: 'translateY(-6px) rotate(-12deg)' },
      { transform: 'translateY(-6px) rotate(10deg)' },
      { transform: 'translateY(-5px) rotate(-7deg)' },
      { transform: 'translateY(-3px) rotate(0)' }
    ], { duration: 1600, easing: 'ease-in-out' });
  }
  async function present(button, card, mod) {
    if (!card.querySelector('.presence-pearl')) {
      const badge = document.createElement('span');
      badge.className = 'presence-pearl';
      badge.textContent = '\u2726';
      badge.title = 'Dijo !presente';
      badge.setAttribute('aria-label', 'Presente');
      card.append(badge);
    }
    await fx.parallel([
      ring(mod),
      animate(button, [
        { transform: 'translateY(-3px)' },
        { transform: 'translateY(-19px)', offset: .4 },
        { transform: 'translateY(-2px)', offset: .75 },
        { transform: 'translateY(-4px)' }
      ], { duration: 1000, easing: 'ease-in-out' })
    ]);
  }
  async function gift(mod) {
    const flight = dot('gift-light', mod.x, mod.y);
    flight.textContent = '\u2726';
    const dx = 180 - mod.x;
    const dy = 53 - mod.y;
    await fx.parallel([
      ring(mod),
      animate(flight, [
        { transform: 'translate(-50%,-50%) scale(.7)', opacity: 0 },
        { transform: `translate(calc(-50% + ${dx * .35 + 26}px),calc(-50% + ${dy * .4}px)) scale(1)`, opacity: 1, offset: .4 },
        { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.7)`, opacity: 1 }
      ], { duration: 1700, easing: 'ease-in-out' })
    ]);
    flight.remove();
    const star = document.querySelector('.crown-star');
    await fx.parallel([
      animate(star, [
        { filter: 'drop-shadow(0 0 3px var(--star-light, #ffe0af55))', scale: '1' },
        { filter: 'drop-shadow(0 0 13px var(--star-light, #ffe0afdd))', scale: '1.12', offset: .35 },
        { filter: 'drop-shadow(0 0 3px var(--star-light, #ffe0af55))', scale: '1' }
      ], { duration: 1500, easing: 'ease-in-out' }),
      ...Array.from({ length: reducedMotion ? 0 : 10 }, (_, i) => {
        const particle = dot('gift-spark', 180, 53);
        const angle = i * Math.PI * 2 / 10;
        return animate(particle, [
          { transform: 'translate(-50%,-50%)', opacity: .9 },
          { transform: `translate(${Math.cos(angle) * 42}px,${Math.sin(angle) * 38}px)`, opacity: 0 }
        ], { duration: 1400, easing: 'ease-out' }).finally(() => particle.remove());
      })
    ]);
  }

  const controller = OverlayEffects.createController({
    scene, api: tree, profiles: tree.mods, cards: tree.cards,
    layer, message: announcement, actions, busyClass: 'is-interacting', delayBefore: 350, delayAfter: 900,
    messages: {
      enter: p => 'Llego ' + p.name + ' \u2728',
      present: p => p.name + ', presente! \u2726',
      gift: p => 'Gracias por tu regalo, ' + p.name + ' \u2661',
      snow: p => p.name + ' trajo la nieve \u2744'
    },
    handlers: {
      enter: ({profile, button}) => fx.parallel([salute(button), ring(profile)]),
      present: ({profile, card, button}) => present(button, card, profile),
      gift: ({profile}) => gift(profile),
      snow: ({profile}) => fx.parallel([ring(profile), fx.snow(profile)])
    }
  });
  window.TreeInteractions = controller;
  // Compatibilidad con controles locales que usan el nombre anterior.
  window.AriInteractions = controller;
  OverlayPanel.mount({
    scene, viewport: tree.viewport, profiles: tree.mods, requiresParticipant: true, controller, actions,
    title: 'Un poquito de magia.', eyebrow: 'EL ARBOL DE LOS MODS',
    intro: 'Elige a alguien del equipito y prueba su momento en el arbol.',
    resetLabel: 'Limpiar estrellas de asistencia',
    reset: () => scene.querySelectorAll('.presence-pearl').forEach(badge => badge.remove()),
    size: {width:360, height:590}
  });
})();
