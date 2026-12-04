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
  const sourceId = params.get('overlay');
  const sourceKey = params.get('key');
  const permanent = Boolean(sourceId && sourceKey);

  if (!permanent && (!session || !token)) {
    diagnostics.set(
      'Enlace incompleto: copia la URL completa de la jarra desde el panel.',
    );
    return;
  }

  if (typeof window.GiftJar?.dropLiveGift !== 'function') {
    diagnostics.set('No se pudo iniciar el motor de la jarra. Recarga la fuente.');
    return;
  }

  const eventsUrl = new URL('/events', location.origin);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(eventsUrl.hostname);
  if (local && eventsUrl.protocol === 'http:') eventsUrl.port = '4100';
  eventsUrl.protocol = eventsUrl.protocol === 'https:' ? 'wss:' : 'ws:';
  const pending = new Map();
  const seen = new Set();
  let socket;
  let timer;
  let disposed = false;
  let resolution;
  let socketSession;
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
    // Cada apertura empieza vacia. Solo un vaciado explicito modifica la fuente.
    if (!Array.isArray(event.gifts) || event.gifts.length !== 0) return;
    GiftJar.clear();
    pending.clear();
    seen.clear();

    report('Jarra vaciada. Esperando nuevos regalos.');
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
      retry = 1000;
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

  function scheduleReconnect(message) {
    if (disposed) return;
    report(
      message ||
        'Sin conexión con el backend. Reintentando; comprueba que esté en esta PC.',
    );
    timer = setTimeout(connect, retry);
    retry = Math.min(retry * 2, 10000);
  }

  function connect() {
    if (disposed) return;
    if (permanent) {
      void resolveAndConnect();
      return;
    }
    openSocket({ session, token });
  }

  async function resolveAndConnect() {
    const controller = new AbortController();
    resolution = controller;
    const timeout = setTimeout(() => controller.abort(), 10000);
    report('Buscando la sesión actual de tu jarra.');
    try {
      const response = await fetch(
        '/api/overlay-source/' + encodeURIComponent(sourceId),
        {
          headers: { authorization: 'Bearer ' + sourceKey },
          credentials: 'omit',
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
          signal: controller.signal,
        },
      );
      if (disposed || controller.signal.aborted) return;
      if (response.status === 404) {
        report('Enlace privado incorrecto o no disponible. Comprueba la URL del panel.');
        return;
      }
      if (!response.ok) throw new Error('Fuente no disponible');
      const current = await response.json();
      if (disposed || controller.signal.aborted) return;
      if (!current.session || !current.token) {
        scheduleReconnect(
          'Tu enlace está listo. Prepara la conexión desde el panel de Live.',
        );
        return;
      }
      if (
        !/^[a-f0-9-]{36}$/.test(current.session) ||
        !/^[a-f0-9]{64}$/.test(current.token)
      ) {
        throw new Error('Sesión no válida');
      }
      openSocket(current);
    } catch {
      if (!disposed)
        scheduleReconnect(
          'No se pudo resolver la fuente. Reintentando con el mismo enlace.',
        );
    } finally {
      clearTimeout(timeout);
      if (resolution === controller) resolution = null;
    }
  }

  function openSocket(credentials) {
    if (disposed) return;
    if (socketSession && socketSession !== credentials.session) {
      restoreState({ gifts: [] });
    }
    socketSession = credentials.session;
    report('Abriendo conexión de la fuente.');
    const query = new URLSearchParams(credentials);
    query.set('replay', '0');
    let current;

    try {
      eventsUrl.search = query.toString();
      current = new WebSocket(eventsUrl.href);
    } catch {
      scheduleReconnect();
      return;
    }

    socket = current;
    current.onopen = () => {
      // Una sesion vencida puede abrir el socket y cerrarlo con 4401 enseguida.
      // La fuente permanente reinicia la espera al recibir un estado valido.
      if (!permanent) retry = 1000;
      report('Conexión abierta.');
    };
    current.onmessage = receiveEvent;
    current.onerror = () => current.close();
    current.onclose = (event) => {
      if (disposed) return;
      if (event.code === 4401) {
        if (permanent) {
          scheduleReconnect(
            'La sesión temporal terminó. Buscando la nueva sin cambiar el enlace.',
          );
          return;
        }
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
      resolution?.abort();
      clearTimeout(timer);
      pending.clear();
      socket?.close();
    },
    { once: true },
  );

  connect();
})();
