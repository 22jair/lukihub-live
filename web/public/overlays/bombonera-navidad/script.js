(() => {
  'use strict';
  const scene = document.querySelector('.jar-scene');
  const container = document.getElementById('gifts');
  const overflowLayer = document.getElementById('overflowGifts');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MAX_VISUALS_PER_EVENT = 8;
  const MAX_PENDING_VISUALS = 24;
  const MAX_JAR_BODIES = 600;
  const MAX_OVERFLOW_VISUALS = 96;
  const MAX_STEPS_PER_FRAME = 2;
  const SPAWN_INTERVAL_MS = 100;
  const mouthY = 192,
    bottomY = 520,
    floorY = 571;
  const sceneWidth = 420,
    sceneCenter = sceneWidth / 2;
  const openingLeft = 116,
    openingRight = 304;
  const lipSamples = [128, 148, 168, 188, 210, 232, 252, 272, 292];
  const world = OverlayPhysics.createPile({
    center: 210,
    floor: bottomY,
    maxBodies: MAX_JAR_BODIES,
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
    maxBodies: MAX_OVERFLOW_VISUALS,
    halfWidth: () => sceneWidth / 2 - 14,
  });
  let total = 0;
  let spilled = 0;
  let generation = 0;
  let frame = null;
  let last = null;
  let accumulator = 0;
  let disposed = false;
  let nextSpawnAt = 0;
  let checkOverflow = false;
  let surfaceRevision = -1;
  let profile;
  const pending = [];
  const overflowAnimations = new Set();

  function surfaceProfile() {
    if (surfaceRevision === world.revision) return profile;
    profile = lipSamples.map((x) => {
      let top = bottomY;
      for (const b of world.bodies) {
        if (!b.sleeping) continue;
        // Una franja pequena evita interpretar los huecos entre iconos como vacios grandes.
        const dx = Math.max(0, Math.abs(b.x - x) - 6);
        if (dx <= b.r) top = Math.min(top, b.y - Math.sqrt(b.r * b.r - dx * dx));
      }
      return { x, top, target: mouthY - 22 * Math.max(0, 1 - Math.abs(x - 210) / 92) };
    });
    surfaceRevision = world.revision;
    return profile;
  }

  function isFull() {
    if (world.bodies.length >= MAX_JAR_BODIES) return true;
    const profile = surfaceProfile();
    // La boca debe estar cubierta y el centro debe formar un pequeno monticulo.
    return (
      profile.every((s) => s.top <= mouthY + 2) &&
      profile.filter((s) => s.top <= s.target).length >= 7
    );
  }
  function drawBody(body) {
    const { x, y, r, angle } = body;
    if (x === body.drawnX && y === body.drawnY && angle === body.drawnAngle) return;
    body.node.style.transform = `translate(${x - r}px,${y - r}px) rotate(${angle}rad)`;
    body.drawnX = x;
    body.drawnY = y;
    body.drawnAngle = angle;
  }

  function update() {
    const averageTop =
      surfaceProfile().reduce((sum, sample) => sum + sample.top, 0) / lipSamples.length;
    scene.classList.toggle('warm', bottomY - averageTop >= (bottomY - mouthY) * 0.35);
    scene.classList.toggle('full', isFull());
  }

  function collectOverflow() {
    // El montículo central se conserva. Solo salen las piezas que pasan los laterales.
    const body = world.bodies.find(
      (body) =>
        body.y >= mouthY - 45 &&
        body.y <= mouthY + 24 &&
        (body.x < openingLeft || body.x > openingRight),
    );
    if (!body) return false;
    world.remove(body);
    void spill(body.gift, body).catch(console.error);
    return true;
  }

  function loop(time) {
    frame = null;
    if (disposed) return;
    const tick = world.bodies.length + floorWorld.bodies.length > 120 ? 1 / 30 : 1 / 60;
    const elapsed = last === null ? tick : (time - last) / 1000;
    last = time;
    const maxTime = tick * MAX_STEPS_PER_FRAME;
    accumulator = Math.min(accumulator + elapsed, maxTime);
    const revision = world.revision;
    const jarMoving = world.active > 0;
    const floorMoving = floorWorld.active > 0;
    const steps = Math.floor(accumulator / tick);
    accumulator -= steps * tick;
    for (let step = 0; step < steps; step++) {
      if (jarMoving) world.step(tick);
      if (floorMoving) floorWorld.step(tick);
    }

    checkOverflow = (checkOverflow || (jarMoving && steps > 0)) && collectOverflow();
    if (pending.length && time >= nextSpawnAt) {
      const gift = pending.shift();
      nextSpawnAt = time + SPAWN_INTERVAL_MS;
      if (isFull()) void spill(gift).catch(console.error);
      else insert(gift);
    }

    if (jarMoving && steps) world.bodies.forEach(drawBody);
    if (floorMoving && steps) floorWorld.bodies.forEach(drawBody);
    if (revision !== world.revision) update();
    if (pending.length || checkOverflow || world.active || floorWorld.active) {
      frame = requestAnimationFrame(loop);
    }
  }

  function wake() {
    if (frame !== null || disposed) return;
    last = null;
    accumulator = 0;
    frame = requestAnimationFrame(loop);
  }

  function clear() {
    generation++;
    total = 0;
    spilled = 0;
    pending.length = 0;
    nextSpawnAt = 0;
    checkOverflow = false;
    cancelAnimationFrame(frame);
    frame = null;
    last = null;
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
  function insert(gift) {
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
    if (!body) return;
    container.append(node);
    drawBody(body);
  }

  async function spill(gift, existing = null) {
    if (floorWorld.bodies.length + overflowAnimations.size >= MAX_OVERFLOW_VISUALS) {
      const oldest = floorWorld.bodies[0];
      if (!oldest) {
        existing?.node.remove();
        return;
      }
      floorWorld.remove(oldest);
      oldest.node.remove();
    }
    spilled++;
    const currentGeneration = generation;
    const node = existing ? existing.node : token(gift);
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
            ? `translate(${existing.x - gift.radius}px,${existing.y - gift.radius}px) rotate(${existing.angle}rad)`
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
      { duration: reducedMotion ? 1 : 1700, easing: 'ease-in' },
    );
    overflowAnimations.add(animation);
    try {
      await animation.finished;
      if (currentGeneration !== generation || disposed) {
        node.remove();
        return;
      }
      const body = floorWorld.add({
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
      if (!body) {
        node.remove();
        return;
      }
      drawBody(body);
      wake();
    } catch (error) {
      node.remove();
      if (error.name !== 'AbortError') throw error;
    } finally {
      overflowAnimations.delete(animation);
      animation.cancel();
    }
  }

  function dropLiveGift(event, count = 1) {
    if (
      disposed ||
      !event ||
      typeof event !== 'object' ||
      !Number.isSafeInteger(count) ||
      count < 1 ||
      count > 10000
    )
      return false;

    total += count;
    const visuals = Math.min(
      count,
      MAX_VISUALS_PER_EVENT,
      MAX_PENDING_VISUALS - pending.length,
    );
    if (!visuals) return true;
    const gift = JarGiftCatalog.fromLiveEvent(event);
    for (let i = 0; i < visuals; i++) pending.push(gift);
    wake();
    return true;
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
      clear();
      viewport.destroy();
    },
    { once: true },
  );
  update();
  window.GiftJar = {
    scene,
    dropLiveGift,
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
    geometry: Object.freeze({
      mouthY,
      floorY,
      openingLeft,
      openingRight,
      sceneWidth,
    }),
  };
})();
