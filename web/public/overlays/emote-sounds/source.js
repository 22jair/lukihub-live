import { createClipCache } from './clip-cache.js';
import { createPlayback } from './playback.js';
import {
  isVoiceTraceId,
  voiceClipHeader,
  traceVoice,
  liveVoiceClipPrefix,
  previewVoiceClipPrefix,
} from '../../shared/chat-voices.mjs';

const hash = new URLSearchParams(location.hash.slice(1));
const search = new URLSearchParams(location.search);
const id = hash.get('overlay') || search.get('overlay');
const key = hash.get('key') || search.get('key');
const debug = document.querySelector('#debug');
const status = debug.querySelector('[role="status"]');
const liveStatus = debug.querySelector('#live-status');
const lastSticker = debug.querySelector('#last-sticker');
const testButton = debug.querySelector('#test-audio');
const retryButton = debug.querySelector('#retry-audio');
debug.hidden = search.get('debug') !== '1';
const blockedChannels = new Set();

function describe(message, blocked = blockedChannels.size > 0) {
  if (debug.hidden) return;
  status.textContent = message;
  retryButton.hidden = !blocked;
}

const stickerResults = {
  unassigned: 'Sin audio asignado.',
  paused: 'Regla en pausa.',
  muted: 'Volumen en 0 %.',
  restricted: 'El espectador no cumple la regla de audiencia.',
  cooldown: 'Aún está en el tiempo de espera.',
  queued: 'Audio enviado al reproductor.',
  full: 'La cola de audio está llena.',
  partial: 'Solo se encoló parte del combo: la cola de audio está llena.',
  invalid: 'Cantidad de regalos no válida.',
};

const INITIAL_RETRY_MS = 1000;
const MAX_RETRY_BASE_MS = 8000;

let socket;
let active = false;
let ready = false;
let disposed = false;
let timer;
let reading;
let delay = INITIAL_RETRY_MS;
let runtime;
let refreshTimer;
let testRule;

async function readSource(signal, clip) {
  const endpoint = new URL(
    `/api/overlay-source/${encodeURIComponent(id)}/sounds`,
    location.origin,
  );
  const headers = { Authorization: `Bearer ${key}` };
  const voice =
    clip?.startsWith(previewVoiceClipPrefix) || clip?.startsWith(liveVoiceClipPrefix);
  if (voice) {
    endpoint.pathname += '/voice';
    headers[voiceClipHeader] = clip;
  } else if (clip) endpoint.searchParams.set('clip', clip);
  const response = await fetch(endpoint, {
    headers,
    cache: 'no-store',
    credentials: 'omit',
    signal,
  });
  if (response.status === 404 && !clip) return null;
  if (!response.ok) throw new Error('Fuente no disponible.');
  if (voice) return response.blob();
  return response.json();
}

const clips = createClipCache(async (path, signal) => {
  if (path.startsWith(previewVoiceClipPrefix) || path.startsWith(liveVoiceClipPrefix))
    return readSource(signal, path);
  const { url } = await readSource(signal, path);
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('No se pudo descargar el audio.');
  return response.blob();
});

async function prepareVoice(path, signal) {
  const blob = await readSource(signal, path);
  if (signal.aborted) throw new DOMException('Clip cancelado', 'AbortError');
  if (blob.size > 2 * 1024 * 1024) throw new Error('Clip demasiado grande.');
  return URL.createObjectURL(blob);
}

function createSourcePlayback(selector, channel) {
  return createPlayback({
    audio: document.querySelector(selector),
    resolveClip: clips.resolve,
    ...(channel === 'chat'
      ? {
          prepareVoice,
          releaseVoice: (url) => URL.revokeObjectURL(url),
        }
      : {}),
    onTrace({ flow, traceId }, stage, outcome) {
      traceVoice(flow, traceId, stage, outcome);
    },
    onState(state) {
      if (state === 'blocked') blockedChannels.add(channel);
      else blockedChannels.delete(channel);
      if (blockedChannels.size) {
        describe('El navegador bloqueó el audio. Pulsa Reintentar audio.');
        return;
      }
      if (state === 'error') describe('No se pudo reproducir el clip.');
      if (state === 'load-error')
        describe('No se pudo descargar el MP3. Repite la prueba.');
      if (state === 'playing') describe('Reproduciendo sonido.');
    },
  });
}

const chatPlayback = createSourcePlayback('#chat-audio', 'chat');
const giftPlayback = createSourcePlayback('#gift-audio', 'gifts');

function stopPlayback() {
  chatPlayback.stop();
  giftPlayback.stop();
  blockedChannels.clear();
  retryButton.hidden = true;
}

function testSavedAudio() {
  if (!ready || !testRule) return;
  const player = testRule.giftId ? giftPlayback : chatPlayback;
  player.enqueue({
    giftId: testRule.giftId,
    creatorId: testRule.creatorId,
    ids: [testRule.emoteId],
    test: true,
  });
}

if (!debug.hidden) {
  testButton.addEventListener('click', testSavedAudio);
  retryButton.addEventListener('click', () => {
    const chatRetried = chatPlayback.retryPlayback();
    const giftsRetried = giftPlayback.retryPlayback();
    if (!chatRetried && !giftsRetried) testSavedAudio();
  });
}

function reset() {
  active = false;
  ready = false;
  testRule = undefined;
  testButton.disabled = true;
  if (!debug.hidden) lastSticker.textContent = 'Esperando un sticker del LIVE.';
  reading?.abort();
  clearTimeout(refreshTimer);
  chatPlayback.setRules([]);
  giftPlayback.setRules([]);
  blockedChannels.clear();
  retryButton.hidden = true;
  runtimeRules = undefined;
  runtimeGiftRules = undefined;
  clips.clear();
}

function reconnect() {
  if (disposed) return;
  reset();
  if (!debug.hidden) liveStatus.textContent = 'Comprobando la conexión con TikTok LIVE.';
  clearTimeout(timer);
  // El margen de hasta 25 % evita que varias fuentes reintenten juntas.
  timer = setTimeout(connect, delay * (1 + Math.random() * 0.25));
  delay = Math.min(delay * 2, MAX_RETRY_BASE_MS);
}

function updateRulesDiagnostics(stickerRules, giftRules) {
  if (debug.hidden) return;
  const allRules = [...stickerRules, ...giftRules];
  const liveRules = allRules.filter(
    (rule) => rule.creatorId !== 'demo' && rule.enabled && rule.volume > 0,
  );
  testRule = liveRules[0] ?? allRules.find((rule) => rule.volume > 0);
  testButton.disabled = !testRule;
  describe(
    liveRules.length
      ? `Fuente activa. Stickers y regalos con audio activo: ${liveRules.length}.`
      : 'Fuente activa. Falta asignar un audio activo con volumen a un sticker o regalo de TikTok.',
  );
}

async function refreshRules(initial = false) {
  reading?.abort();
  const controller = new AbortController();
  reading = controller;
  if (initial) {
    ready = false;
  }
  try {
    const data = await readSource(controller.signal);
    if (!active || controller.signal.aborted) return;
    if (!data || data.session !== runtime) {
      socket.close();
      return;
    }
    const serialized = JSON.stringify(data.rules);
    const serializedGifts = JSON.stringify(data.giftRules ?? []);
    const chatChanged = serialized !== runtimeRules;
    const giftsChanged = serializedGifts !== runtimeGiftRules;
    if (chatChanged) {
      chatPlayback.setRules(data.rules);
      blockedChannels.delete('chat');
      runtimeRules = serialized;
    }
    if (giftsChanged) {
      giftPlayback.setRules([], data.giftRules ?? []);
      blockedChannels.delete('gifts');
      runtimeGiftRules = serializedGifts;
    }
    if (!ready || chatChanged || giftsChanged) {
      updateRulesDiagnostics(data.rules, data.giftRules ?? []);
    }
    ready = true;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshRules, 60_000);
  } catch {
    if (!controller.signal.aborted) socket.close();
  }
}

let runtimeRules;
let runtimeGiftRules;

function enqueueVoice(path, flow, traceId) {
  if (!isVoiceTraceId(traceId)) return;
  if (!ready) {
    traceVoice(flow, traceId, 'queue', 'not-ready');
    return;
  }
  chatPlayback.enqueuePreview(path, { flow, traceId });
}

function handleMessage(message) {
  let data;
  try {
    data = JSON.parse(message.data);
  } catch {
    return;
  }
  if (!data) return;
  if (data.type === 'audio-source') {
    if (typeof data.active !== 'boolean') return;
    // Un upgrade puede terminar en 4401. Solo el canal autorizado confirma la sesión.
    delay = INITIAL_RETRY_MS;
    reset();
    active = data.active;
    if (active) void refreshRules(true);
    else describe('En espera. Ya hay otra fuente de audio activa.');
  } else if (active && data.type === 'audio-rules-changed') {
    void refreshRules();
  } else if (
    data.type === 'audio-voice-preview' &&
    typeof data.clipId === 'string' &&
    /^[a-f0-9-]{36}$/.test(data.clipId)
  ) {
    enqueueVoice(previewVoiceClipPrefix + data.clipId, 'manual-source', data.traceId);
  } else if (
    data.type === 'audio-voice-live' &&
    typeof data.ticket === 'string' &&
    data.ticket.length <= 2400
  ) {
    enqueueVoice(liveVoiceClipPrefix + data.ticket, 'live', data.traceId);
  } else if (active && data.type === 'audio-voice-diagnostic') {
    describe(
      data.reason === 'settings'
        ? 'Llegó un comando de voz desde TikTok, pero falta cargar su regla de audiencia. Reconecta TikTok.'
        : 'Llegó un comando de voz desde TikTok, pero los permisos detectados no cumplen la regla.',
    );
  } else if (data.type === 'status') {
    if (!debug.hidden) {
      liveStatus.textContent =
        data.state === 'connected'
          ? `TikTok LIVE conectado${data.username ? ' · @' + data.username : ''}.`
          : 'TikTok LIVE sin conexión activa.';
    }
    if (data.state !== 'connected') stopPlayback();
  } else if (
    ready &&
    (data.type === 'audio-live-gift' ||
      (data.type === 'audio-gift' && data.test === true))
  ) {
    if (typeof data.giftId !== 'string' || !/^[1-9]\d{0,29}$/.test(data.giftId)) return;
    const result = giftPlayback.enqueue(data);
    if (!debug.hidden && result !== 'duplicate')
      lastSticker.textContent = `Regalo ${data.giftId}. ${stickerResults[result]}`;
  } else if (ready && Array.isArray(data.ids)) {
    const live = data.type === 'audio-live-emotes';
    const manual =
      data.type === 'audio-emotes' && (data.test === true || data.creatorId === 'demo');
    if (!live && !manual) return;
    const result = chatPlayback.enqueue(data);
    if (!debug.hidden && live && result !== 'duplicate') {
      lastSticker.textContent = `Recibido: ${data.ids.slice(0, 4).join(', ')}. ${stickerResults[result]}`;
    }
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
    nextSocket.onmessage = (message) => {
      if (!disposed && nextSocket === socket) handleMessage(message);
    };
    nextSocket.onerror = () => nextSocket.close();
    nextSocket.onclose = (event) => {
      if (disposed || nextSocket !== socket) return;
      socket = undefined;
      if (event.code === 4403) {
        reset();
        if (!debug.hidden) liveStatus.textContent = 'Conexión de la fuente rechazada.';
        describe(
          'El servidor rechazó el origen de esta fuente. Revisa la configuración.',
        );
        return;
      }
      describe(
        event.code === 4401
          ? 'La sesión de audio venció. Buscando una nueva con el mismo enlace.'
          : 'Fuente desconectada. Reintentando…',
      );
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
  const previousSocket = socket;
  socket = undefined;
  previousSocket?.close();
});
window.addEventListener('pageshow', (event) => {
  if (!event.persisted || !id || !key) return;
  disposed = false;
  void connect();
});

if (id && key) void connect();
else describe('Copia el enlace desde Sonidos de emotes.');
