import { createClipCache } from './clip-cache.js';
import { createPlayback } from './playback.js';

const hash = new URLSearchParams(location.hash.slice(1));
const search = new URLSearchParams(location.search);
const id = hash.get('overlay') || search.get('overlay');
const key = hash.get('key') || search.get('key');
const debug = document.querySelector('#debug');
const status = debug.querySelector('p');
const retryButton = debug.querySelector('button');
debug.hidden = search.get('debug') !== '1';

function describe(message, blocked = false) {
  status.textContent = message;
  retryButton.hidden = !blocked;
}

let socket;
let active = false;
let ready = false;
let disposed = false;
let timer;
let reading;
let delay = 1000;
let runtime;
let refreshTimer;

async function readSource(signal, clip) {
  const endpoint = new URL(
    `/api/overlay-source/${encodeURIComponent(id)}/sounds`,
    location.origin,
  );
  if (clip) endpoint.searchParams.set('clip', clip);
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${key}` },
    cache: 'no-store',
    credentials: 'omit',
    signal,
  });
  if (response.status === 404 && !clip) return null;
  if (!response.ok) throw new Error('Fuente no disponible.');
  return response.json();
}

const clips = createClipCache(async (path, signal) => {
  const { url } = await readSource(signal, path);
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('No se pudo descargar el audio.');
  return response.blob();
});

const playback = createPlayback({
  audio: document.querySelector('audio'),
  resolveClip: clips.resolve,
  onState(state) {
    if (state === 'blocked')
      describe('El navegador bloqueó el audio. Actívalo y repite la prueba.', true);
    if (state === 'error') describe('No se pudo reproducir el clip.');
    if (state === 'expired') describe('El clip caducó. Repite la prueba.');
    if (state === 'playing') describe('Reproduciendo sonido.');
  },
});
retryButton.addEventListener('click', playback.retryPlayback);

function reset() {
  active = false;
  ready = false;
  reading?.abort();
  clearTimeout(refreshTimer);
  playback.setRules([]);
  clips.clear();
}

function reconnect() {
  if (disposed) return;
  reset();
  clearTimeout(timer);
  timer = setTimeout(connect, delay);
  delay = Math.min(delay * 2, 10_000);
}

async function refreshRules(initial = false) {
  reading?.abort();
  const controller = new AbortController();
  reading = controller;
  if (initial) {
    ready = false;
    playback.setRules([]);
  }
  try {
    const data = await readSource(controller.signal);
    if (!active || controller.signal.aborted) return;
    if (!data || data.session !== runtime) {
      socket.close();
      return;
    }
    const serialized = JSON.stringify(data.rules);
    if (!ready || serialized !== runtimeRules) {
      playback.setRules(data.rules);
      runtimeRules = serialized;
    }
    ready = true;
    if (initial) describe('Fuente activa. Esperando emotes.');
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshRules, 60_000);
  } catch {
    if (!controller.signal.aborted) socket.close();
  }
}

let runtimeRules = '';

function handleMessage(message) {
  let data;
  try {
    data = JSON.parse(message.data);
  } catch {
    return;
  }
  if (data.type === 'audio-source') {
    reset();
    active = data.active;
    if (active) void refreshRules(true);
    else describe('En espera. Ya hay otra fuente de audio activa.');
  } else if (active && data.type === 'audio-rules-changed') {
    void refreshRules(true);
  } else if (data.type === 'status' && data.state !== 'connected') {
    playback.stop();
  } else if (ready && data.type === 'audio-emotes' && Array.isArray(data.ids)) {
    playback.enqueue(data);
  }
}

async function connect() {
  const controller = new AbortController();
  reading = controller;
  try {
    const data = await readSource(controller.signal);
    if (disposed || controller.signal.aborted) return;
    if (!data) {
      describe('El enlace de audio no es válido.');
      return;
    }
    if (!data.session) {
      describe('En espera de una sesión de LukiHub Live.');
      reconnect();
      return;
    }
    const endpoint = new URL('/events', location.origin);
    if (
      endpoint.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname)
    ) {
      endpoint.port = '4100';
    }
    endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
    endpoint.search = new URLSearchParams({
      session: data.session,
      token: data.token,
      channel: 'audio',
    });
    runtime = data.session;
    const nextSocket = new WebSocket(endpoint);
    socket = nextSocket;
    nextSocket.onopen = () => {
      delay = 1000;
    };
    nextSocket.onmessage = handleMessage;
    nextSocket.onerror = () => nextSocket.close();
    nextSocket.onclose = () => {
      if (disposed || nextSocket !== socket) return;
      describe('Fuente desconectada. Reintentando…');
      reconnect();
    };
  } catch {
    if (!disposed && !controller.signal.aborted) reconnect();
  }
}

window.addEventListener('pagehide', () => {
  disposed = true;
  clearTimeout(timer);
  reset();
  socket?.close();
});
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  disposed = false;
  void connect();
});

if (id && key) void connect();
else describe('Copia el enlace desde Sonidos de emotes.');
