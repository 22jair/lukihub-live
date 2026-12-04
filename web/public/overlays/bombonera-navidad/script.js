(() => {
  'use strict';
  const scene = document.querySelector('.jar-scene');
  const container = document.getElementById('gifts');
  const overflowLayer = document.getElementById('overflowGifts');
  const fx = OverlayEffects.createEffects(document.getElementById('effectLayer'));
  const mouthY = 192,
    bottomY = 520,
    floorY = 571;
  const sceneWidth = 420,
    jarOffsetX = 0,
    sceneCenter = sceneWidth / 2;
  const openingLeft = 116,
    openingRight = 304;
  const lipSamples = [128, 148, 168, 188, 210, 232, 252, 272, 292];
  const world = OverlayPhysics.createPile({
    center: 210,
    floor: bottomY,
    halfWidth(y) {
      if (y < mouthY) return 101 + (mouthY - y) * 0.3;
      if (y < 218) return 91;
      if (y < 295) return 91 + ((y - 218) / 77) * 57;
      if (y < 460) return 148;
      return 148 - Math.min(1, (y - 460) / 65) * 27;
    },
  });
  const floorWorld = OverlayPhysics.createPile({
    center: sceneCenter,
    floor: floorY,
    halfWidth: () => sceneWidth / 2 - 14,
  });
  let total = 0,
    spilled = 0,
    generation = 0,
    selected = 'rose',
    frame = null,
    last = 0,
    accumulator = 0,
    disposed = false,
    preloading = false;
  const overflowAnimations = new Set();
  function surfaceProfile() {
    return lipSamples.map((x) => {
      let top = bottomY;
      for (const b of world.bodies) {
        if (!b.sleeping) continue;
        // Una franja pequena evita interpretar los huecos entre iconos como vacios grandes.
        const dx = Math.max(0, Math.abs(b.x - x) - 6);
        if (dx <= b.r) top = Math.min(top, b.y - Math.sqrt(b.r * b.r - dx * dx));
      }
      return { x, top, target: mouthY - 22 * Math.max(0, 1 - Math.abs(x - 210) / 92) };
    });
  }
  function surface() {
    return surfaceProfile().reduce((sum, s) => sum + s.top, 0) / lipSamples.length;
  }
  function isFull() {
    const profile = surfaceProfile();
    // La boca debe estar cubierta y el centro debe formar un pequeno monticulo.
    return (
      profile.every((s) => s.top <= mouthY + 2) &&
      profile.filter((s) => s.top <= s.target).length >= 7
    );
  }
  function draw() {
    for (const b of [...world.bodies, ...floorWorld.bodies])
      b.node.style.transform = `translate(${b.x - b.r}px,${b.y - b.r}px) rotate(${b.angle}rad)`;
  }
  function update() {
    const level = Math.min(
      100,
      Math.max(0, ((bottomY - surface()) / (bottomY - mouthY)) * 100),
    );
    scene.classList.toggle('warm', level >= 35);
    scene.classList.toggle('full', isFull());
  }
  function collectOverflow() {
    for (const body of [...world.bodies]) {
      // El monticulo central se conserva; solo salen las piezas que pasan los laterales.
      if (
        body.y >= mouthY - 45 &&
        body.y <= mouthY + 24 &&
        (body.x < openingLeft || body.x > openingRight)
      ) {
        world.remove(body);
        spill(body.gift, body).catch(console.error);
      }
    }
  }
  function loop(time) {
    frame = null;
    if (disposed || preloading) return;
    const elapsed = last ? Math.min((time - last) / 1000, 0.05) : 1 / 60;
    last = time;
    accumulator += elapsed;
    const tick = world.bodies.length + floorWorld.bodies.length > 120 ? 1 / 30 : 1 / 60;
    while (accumulator >= tick) {
      world.step(tick);
      floorWorld.step(tick);
      accumulator -= tick;
    }
    collectOverflow();
    draw();
    update();
    if (world.active || floorWorld.active) frame = requestAnimationFrame(loop);
  }
  function wake() {
    last = 0;
    if (frame === null && !disposed && !preloading) frame = requestAnimationFrame(loop);
  }
  function clear() {
    generation++;
    total = 0;
    spilled = 0;
    cancelAnimationFrame(frame);
    frame = null;
    last = 0;
    accumulator = 0;
    for (const animation of overflowAnimations) animation.cancel();
    overflowAnimations.clear();
    overflowLayer.replaceChildren();
    container.replaceChildren();
    world.clear();
    floorWorld.clear();
    update();
  }
  function token(gift) {
    const node = document.createElement('div');
    node.className = 'gift-token';
    node.style.width = node.style.height = gift.radius * 2 + 'px';
    const image = new Image();
    image.alt = gift.label;
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    if (gift.fallbackImage && gift.image !== gift.fallbackImage) {
      image.onerror = () => {
        image.onerror = null;
        image.src = gift.fallbackImage;
      };
    }
    image.src = gift.image;
    node.append(image);
    return node;
  }
  function insert(gift, defer = false) {
    if (!gift) return null;
    const node = token(gift);
    const body = world.add({
      x: 130 + Math.random() * 160,
      y: 45,
      r: gift.radius,
      vx: (Math.random() - 0.5) * 35,
      vy: 20,
      angle: (Math.random() - 0.5) * 0.8,
      spin: (Math.random() - 0.5) * 2,
      node,
      giftId: gift.id,
      gift,
    });
    if (!body) return null;
    container.append(node);
    total++;
    if (!defer) {
      draw();
      update();
      wake();
    }
    return body;
  }
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function spill(gift, existing = null) {
    if (!existing) total++;
    spilled++;
    update();
    const currentGeneration = generation;
    const node = existing ? existing.node : token(gift);
    node.classList.add('overflowing');
    overflowLayer.append(node);
    const side = existing ? (existing.x < 210 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1;
    // Todo el espacio lateral, desde cerca de la base hasta el borde del piso.
    const nearBase = 108 + gift.radius;
    const outerEdge = sceneWidth / 2 - 30;
    const endX = sceneCenter + side * (nearBase + Math.random() * (outerEdge - nearBase));
    const animation = node.animate(
      [
        {
          transform: existing
            ? `translate(${existing.x + jarOffsetX - gift.radius}px,${existing.y - gift.radius}px) rotate(${existing.angle}rad)`
            : `translate(${sceneCenter - gift.radius}px,35px) rotate(-15deg)`,
        },
        {
          transform: `translate(${sceneCenter - gift.radius}px,149px) rotate(15deg)`,
          offset: 0.32,
        },
        {
          transform: `translate(${sceneCenter - gift.radius + side * 100}px,177px) rotate(${side * 75}deg)`,
          offset: 0.58,
        },
        {
          transform:
            'translate(' +
            (endX - gift.radius) +
            'px,550px) rotate(' +
            side * 150 +
            'deg)',
        },
      ],
      { duration: fx.reducedMotion ? 1 : 1700, easing: 'ease-in' },
    );
    overflowAnimations.add(animation);
    try {
      await animation.finished;
      if (currentGeneration !== generation || disposed) {
        node.remove();
        return;
      }
      floorWorld.add({
        x: endX,
        y: 550 + gift.radius,
        r: gift.radius,
        vx: (Math.random() - 0.5) * 36,
        vy: 90 + Math.random() * 40,
        angle: side * 2.6,
        spin: side,
        node,
        giftId: gift.id,
        gift,
      });
      draw();
      wake();
    } catch (error) {
      node.remove();
      if (error.name !== 'AbortError') throw error;
    } finally {
      overflowAnimations.delete(animation);
      animation.cancel();
    }
  }
  async function dropTokens(gift, count, immediate = false) {
    if (!gift || !Number.isInteger(count) || count < 1 || count > 10000) return false;
    const currentGeneration = generation;
    let flights = [];
    for (let i = 0; i < count; i++) {
      if (generation !== currentGeneration || disposed) break;
      if (isFull()) flights.push(spill(gift));
      else insert(gift);
      if (count <= 20 && i < count - 1)
        await wait(fx.reducedMotion || immediate ? 0 : 100);
      else if (i % 20 === 19) {
        await fx.parallel(flights);
        flights = [];
        await wait(fx.reducedMotion ? 0 : 16);
      }
    }
    await fx.parallel(flights);
    return true;
  }
  function drop(id = selected, count = 1) {
    return dropTokens(
      JarGifts.find((gift) => gift.id === id),
      count,
    );
  }
  function dropLiveGift(event, count = 1, { immediate = false } = {}) {
    return dropTokens(JarGiftCatalog.fromLiveEvent(event), count, immediate);
  }
  async function fill() {
    if (preloading) return false;
    preloading = true;
    cancelAnimationFrame(frame);
    frame = null;
    const currentGeneration = generation;
    try {
      // Simula caidas reales mas rapido; nunca asigna una cuadricula ni recoloca la pila.
      let added = 0;
      while (!isFull() && generation === currentGeneration && !disposed) {
        const body = insert(JarGifts[Math.floor(Math.random() * JarGifts.length)], true);
        if (!body) break;
        for (let step = 0; step < 480 && !body.sleeping; step++) world.step(1 / 60);
        added++;
        if (added % 8 === 0) {
          draw();
          update();
          await wait(0);
        }
        // Resguardo ante una simulacion defectuosa; no define la capacidad del recipiente.
        if (added >= 3000)
          throw new Error('No se pudo completar la simulacion del llenado');
      }
      draw();
      update();
      return true;
    } finally {
      preloading = false;
      wake();
    }
  }
  for (let i = 0; i < 15; i++) {
    const x = 129 + i * 11.5,
      y = 560 - Math.pow((x - 210) / 85, 2) * 6;
    OverlayCore.svg(
      'circle',
      { cx: x, cy: y, r: 1.4, class: 'base-light' },
      document.getElementById('baseLights'),
    );
  }
  OverlayCore.ambientSnow(document.getElementById('snow'), {
    className: 'snow-dot',
    count: 14,
    duration: 16,
    variation: 9,
  });
  const viewport = OverlayCore.createViewport(scene, sceneWidth, 680, { center: true });
  addEventListener(
    'pagehide',
    () => {
      disposed = true;
      cancelAnimationFrame(frame);
      for (const animation of overflowAnimations) animation.cancel();
    },
    { once: true },
  );
  update();
  window.GiftJar = {
    scene,
    viewport,
    drop,
    dropLiveGift,
    fill,
    clear,
    get count() {
      return total;
    },
    get stored() {
      return world.bodies.length;
    },
    get spilled() {
      return spilled;
    },
    get onFloor() {
      return floorWorld.bodies.length;
    },
    get full() {
      return isFull();
    },
    get surfaceProfile() {
      return surfaceProfile();
    },
    geometry: Object.freeze({
      mouthY,
      floorY,
      openingLeft,
      openingRight,
      sceneWidth,
      jarOffsetX,
    }),
    getSelected: () => selected,
    setSelected(id) {
      if (JarGifts.some((g) => g.id === id)) selected = id;
    },
    pause() {},
    resume() {},
    highlight() {},
  };
})();
