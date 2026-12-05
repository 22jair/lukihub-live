(() => {
  'use strict';
  function svg(tag, attributes = {}, parent) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    if (parent) parent.append(node);
    return node;
  }
  function createRotation({ cards, activeClass, interval, onChange = () => {} }) {
    let active = -1,
      timer,
      locked = false;
    function highlight(index) {
      if (!Number.isInteger(index) || !cards[index] || active === index) return;
      if (active >= 0) cards[active].classList.remove(activeClass);
      active = index;
      cards[active].classList.add(activeClass);
      onChange(index);
    }
    function restart() {
      clearInterval(timer);
      if (!locked && cards.length > 1)
        timer = setInterval(() => {
          if (!document.hidden && !locked) highlight((active + 1) % cards.length);
        }, interval);
    }
    cards.forEach(
      (card, index) =>
        (card.querySelector('button').onclick = () => {
          if (!locked) {
            highlight(index);
            restart();
          }
        }),
    );
    highlight(0);
    restart();
    return {
      highlight,
      pause() {
        locked = true;
        clearInterval(timer);
      },
      resume() {
        locked = false;
        restart();
      },
      destroy() {
        clearInterval(timer);
      },
    };
  }
  function createViewport(scene, width, height, { center = false } = {}) {
    let container, observer;
    function fit() {
      const bounds = container
        ? container.getBoundingClientRect()
        : { width: innerWidth, height: innerHeight };
      const scale = Math.min(bounds.width / width, bounds.height / height);

      if (center) {
        const left = (bounds.width - width * scale) / 2;
        const top = (bounds.height - height * scale) / 2;
        scene.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;
      } else {
        scene.style.transform = `scale(${scale})`;
      }
    }
    addEventListener('resize', fit);
    fit();
    return {
      fit,
      mount(element) {
        container = element;
        observer?.disconnect();
        observer = new ResizeObserver(fit);
        observer.observe(element);
        fit();
      },
      destroy() {
        observer?.disconnect();
        removeEventListener('resize', fit);
      },
    };
  }
  function ambientSnow(
    container,
    {
      count = 18,
      className = 'flake',
      left = 0,
      spread = 96,
      duration = 12,
      variation = 9,
      maxSize = 3,
    } = {},
  ) {
    for (let i = 0; i < count; i++) {
      const node = document.createElement('span');
      node.className = className;
      const size = 1 + Math.random() * (maxSize - 1);
      node.style.cssText = `left:${left + Math.random() * spread}%;width:${size}px;height:${size}px;animation-duration:${duration + Math.random() * variation}s;animation-delay:-${Math.random() * (duration + variation)}s`;
      container.append(node);
    }
  }
  window.OverlayCore = Object.freeze({
    svg,
    createRotation,
    createViewport,
    ambientSnow,
  });
})();
