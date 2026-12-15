import { phrases } from './phrases.mjs';
import { categories, parseFortuneSettings } from './model.mjs';
import { FORTUNE_READ_MS } from './queue.mjs';

export function connectFortuneSource({
  root,
  settings,
  id,
  key,
  onSettings = () => {},
  onError = () => {},
  environment = window,
}) {
  let socket, retryTimer, request;
  let disposed = false;
  let retry = 1000;
  let rendered = '';
  let turnId;
  let clearSnow = () => {};
  const paper = root.querySelector('.fortune-paper');
  const progress = root.querySelector('.fortune-timer');
  const bar = progress.querySelector('span');
  const progressLabel = progress.querySelector('.fortune-timer-label');
  const motion = environment.matchMedia('(prefers-reduced-motion: reduce)');
  const avatar = root.querySelector('.fortune-avatar');
  const avatarImage = avatar.querySelector('img');
  let participant = '';
  if (avatarImage)
    avatarImage.onerror = () => {
      avatar.textContent = participant.slice(0, 1).toLocaleUpperCase();
    };

  function snow() {
    clearSnow();
    if (settings.theme !== 'christmas' || motion.matches) return;
    const flakes = [];
    const changed = () => {
      if (motion.matches) clearSnow();
    };
    clearSnow = () => {
      flakes.forEach((flake) => {
        flake.onanimationend = null;
        flake.remove();
      });
      motion.removeEventListener('change', changed);
      clearSnow = () => {};
    };
    motion.addEventListener('change', changed);
    const decor = root.querySelector('.fortune-christmas-decor');
    for (let i = 0; i < 12; i++) {
      const flake = root.ownerDocument.createElement('span');
      flake.className = 'fortune-snowflake';
      flake.textContent = '❄';
      flake.style.left = `${4 + i * 8}%`;
      flake.style.animationDelay = `${i * 40}ms`;
      flake.style.fontSize = `${2 + (i % 3)}cqw`;
      if (i === 11) flake.onanimationend = () => clearSnow();
      flakes.push(flake);
      decor.append(flake);
    }
    changed();
  }

  function render(state) {
    if (state?.type !== 'fortune-state') return;
    const active = state.active;
    if (active === null) {
      clearSnow();
      root.dataset.phase = 'idle';
      paper.hidden = progress.hidden = true;
      rendered = '';
      turnId = undefined;
      return;
    }
    if (
      !active ||
      typeof active.id !== 'string' ||
      typeof active.user !== 'string' ||
      active.user.length > 64 ||
      !['opening', 'revealed'].includes(active.phase) ||
      !Number.isFinite(active.remainingMs) ||
      active.remainingMs < 0 ||
      !Number.isFinite(active.deadline)
    )
      return;
    const phrase = phrases.find((item) => item.id === active.phrase?.id);
    if (!phrase) return;
    progressLabel.textContent =
      state.pending > 0 ? 'Siguiente galleta' : 'Volviendo a la galleta';
    const stamp = `${active.id}:${active.phase}:${active.deadline}`;
    if (rendered === stamp) return;
    rendered = stamp;
    participant = active.user;
    root.querySelector('.fortune-recipient').textContent = participant;
    if (!avatarImage?.isConnected)
      avatar.textContent = participant.slice(0, 1).toLocaleUpperCase();
    root.querySelector('.fortune-category').textContent = categories.find(
      ({ id }) => id === phrase.category,
    ).label;
    root.querySelector('.fortune-message').textContent = phrase.text;
    const newTurn = active.id !== turnId;
    turnId = active.id;
    paper.hidden = active.phase !== 'revealed';
    progress.hidden = active.phase !== 'revealed';
    if (active.phase === 'opening' && newTurn) {
      root.dataset.phase = 'idle';
      void root.offsetWidth;
      root.dataset.phase = 'opening';
      snow();
    } else {
      root.dataset.phase = active.phase;
    }
    if (active.phase === 'revealed') {
      const remaining = Math.min(FORTUNE_READ_MS, active.remainingMs);
      bar.style.animation = 'none';
      bar.style.transform = `scaleX(${remaining / FORTUNE_READ_MS})`;
      void bar.offsetWidth;
      bar.style.animation = `fortune-countdown ${FORTUNE_READ_MS}ms linear ${remaining - FORTUNE_READ_MS}ms forwards`;
    }
  }

  function later() {
    if (disposed) return;
    const delay = retry + Math.floor(Math.random() * retry * 0.2);
    retry = Math.min(retry * 2, 30000);
    retryTimer = environment.setTimeout(() => resolve(), delay);
  }

  function open(credentials) {
    if (disposed) return;
    if (
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(credentials?.session ?? '') ||
      !/^[a-f0-9]{64}$/.test(credentials?.token ?? '')
    ) {
      later();
      return;
    }
    const url = new URL('/events', environment.location.origin);
    if (
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    )
      url.port = '4100';
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.search = new URLSearchParams({
      session: credentials.session,
      token: credentials.token,
      channel: 'fortune',
      replay: '0',
    }).toString();
    const current = new environment.WebSocket(url.href);
    socket = current;
    current.onopen = () => {
      if (socket === current) retry = 1000;
    };
    current.onmessage = (message) => {
      if (disposed || socket !== current) return;
      let state;
      try {
        state = JSON.parse(message.data);
      } catch {
        return;
      }
      render(state);
    };
    current.onclose = (event) => {
      if (disposed || socket !== current) return;
      socket = undefined;
      if (event.code !== 4403) later();
    };
  }

  async function resolve() {
    if (disposed) return;
    const controller = new AbortController();
    request = controller;
    try {
      const response = await environment.fetch(`/api/overlay-source/${id}/fortune`, {
        headers: { authorization: `Bearer ${key}` },
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      });
      if (disposed) return;
      if ([401, 403, 404].includes(response.status)) {
        onError('El enlace de la galleta no es válido. Revisa el enlace privado.');
        return;
      }
      if (!response.ok) throw new Error('Fuente no disponible');
      const data = await response.json();
      if (disposed) return;
      if (!settings) {
        settings = parseFortuneSettings(data.settings);
        if (!settings) throw new Error('Configuración no disponible');
        onSettings(settings);
      }
      onError('');
      open(data.live);
    } catch {
      if (!disposed) {
        onError('La galleta no está disponible. Reintentando automáticamente…');
        later();
      }
    } finally {
      if (request === controller) request = undefined;
    }
  }

  void resolve();
  return () => {
    disposed = true;
    environment.clearTimeout(retryTimer);
    request?.abort();
    clearSnow();
    if (avatarImage) avatarImage.onerror = null;
    if (socket) {
      socket.onclose = socket.onmessage = socket.onopen = null;
      socket.close();
      socket = undefined;
    }
  };
}
