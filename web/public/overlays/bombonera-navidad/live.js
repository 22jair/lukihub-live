(() => {
  'use strict';

  const diagnostics = window.JarDiagnostics || { set() {} };
  const params = new URLSearchParams(location.search);

  if (params.get('live') !== '1') {
    diagnostics.set('Modo de prueba local: este enlace no recibe eventos del LIVE.');
    return;
  }

  // Se admiten los enlaces antiguos; los nuevos llevan las claves antes del fragmento.
  const fragment = new URLSearchParams((location.hash || '').replace(/^#/, ''));
  const session = params.get('session') || fragment.get('session');
  const token = params.get('token') || fragment.get('token');

  if (!session || !token) {
    diagnostics.set(
      'Enlace incompleto: copia la URL completa de la jarra desde el panel.',
    );
    return;
  }

  if (typeof window.GiftJar?.dropLiveGift !== 'function') {
    diagnostics.set('No se pudo iniciar el motor de la jarra. Recarga la fuente.');
    return;
  }

  const host = location.hostname === 'localhost' ? 'localhost' : '127.0.0.1';
  const query = new URLSearchParams({ session, token });
  const pending = new Map();
  const seen = new Set();
  let socket;
  let timer;
  let disposed = false;
  let running = false;
  let retry = 1000;
  let liveState = 'esperando estado';
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function report(message) {
    diagnostics.set(message + ' · TikTok: ' + liveState);
  }

  function enqueue(gift, count, restoring = false) {
    const key = JSON.stringify([gift.giftId, gift.imageUrl || '']);
    const queued = pending.get(key);
    if (queued) {
      queued.count += count;
    } else {
      pending.set(key, { gift, count, restoring });
    }
    void drain();
  }

  async function drain() {
    if (running) return;
    running = true;

    try {
      while (!disposed && pending.size) {
        const [key, queued] = pending.entries().next().value;
        const batch = Math.min(queued.count, 20);
        if (queued.count === batch) pending.delete(key);
        else queued.count -= batch;

        await GiftJar.dropLiveGift(queued.gift, batch, { immediate: queued.restoring });
        await wait(queued.restoring ? 0 : 20);
      }
    } catch (error) {
      report('Error al dibujar los regalos. Recarga la fuente.');
      console.error('No se pudo representar un regalo.', error);
    } finally {
      running = false;
    }
  }

  function restoreState(event) {
    if (!Array.isArray(event.gifts)) return;
    GiftJar.clear();
    pending.clear();
    seen.clear();

    for (const gift of event.gifts) {
      if (
        typeof gift?.giftId === 'string' &&
        Number.isSafeInteger(gift.count) &&
        gift.count > 0
      ) {
        enqueue(gift, gift.count, true);
      }
    }
    report('Fuente conectada. Contenido de la jarra sincronizado.');
  }

  function receiveEvent(message) {
    if (disposed) return;
    let event;

    try {
      event = JSON.parse(message.data);
    } catch {
      return;
    }

    if (event?.type === 'status') {
      liveState = String(event.state || 'desconocido');
      report('Fuente conectada.');
      return;
    }
    if (event?.type === 'jar-state') {
      restoreState(event);
      return;
    }
    if (
      event?.type !== 'gift' ||
      typeof event.id !== 'string' ||
      !Number.isSafeInteger(event.count) ||
      event.count < 1 ||
      event.count > 10000 ||
      seen.has(event.id)
    )
      return;

    seen.add(event.id);
    if (seen.size > 5000) seen.delete(seen.values().next().value);
    enqueue(
      {
        giftId: String(event.giftId ?? event.id),
        name: String(event.name || 'Regalo'),
        imageUrl: typeof event.imageUrl === 'string' ? event.imageUrl : '',
      },
      event.count,
    );
    report('Recibiendo regalos.');
  }

  function scheduleReconnect() {
    if (disposed) return;
    report('Sin conexión con el backend. Reintentando; comprueba que esté en esta PC.');
    timer = setTimeout(connect, retry);
    retry = Math.min(retry * 2, 10000);
  }

  function connect() {
    if (disposed) return;
    report('Abriendo conexión de la fuente.');
    let current;

    try {
      current = new WebSocket(`ws://${host}:4100/events?${query}`);
    } catch {
      scheduleReconnect();
      return;
    }

    socket = current;
    current.onopen = () => {
      retry = 1000;
      report('Conexión abierta.');
    };
    current.onmessage = receiveEvent;
    current.onerror = () => current.close();
    current.onclose = (event) => {
      if (disposed) return;
      if (event.code === 4401) {
        report('Enlace vencido o incorrecto. Copia uno nuevo desde el panel.');
        return;
      }
      if (event.code === 4403) {
        report('El backend rechazó el origen de esta fuente. Revisa la configuración.');
        return;
      }
      scheduleReconnect();
    };
  }

  addEventListener(
    'pagehide',
    () => {
      disposed = true;
      clearTimeout(timer);
      pending.clear();
      socket?.close();
    },
    { once: true },
  );

  connect();
})();
