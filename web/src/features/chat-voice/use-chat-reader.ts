'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { getSessionEventsUrl } from '../live/api';
import { parseChatVoiceSession } from '../live/protocol';
import { subscribeToLiveStatus } from '../live/status-connection';
import { parseChatComment } from './comments';
import type { ChatComment } from './comments';

const readerLabels = {
  connecting: 'Conectando con el servidor…',
  disconnected: 'Conexión interrumpida. Reintentando…',
  waiting: 'Esperando que conectes un LIVE de TikTok.',
  occupied: 'Otra pestaña está leyendo. Detén la lectura allí para continuar aquí.',
  reading: 'Escuchando comentarios de TikTok.',
};

export function useChatReader({
  readComment,
  clearAudio,
}: {
  readComment: (comment: ChatComment) => void;
  clearAudio: () => void;
}) {
  const [enabled, setEnabled] = useState(false);
  const [state, setState] = useState<keyof typeof readerLabels>('connecting');
  const [error, setError] = useState('');
  const stopConnection = useRef<(() => void) | null>(null);
  const read = useEffectEvent(readComment);
  const clear = useEffectEvent(clearAudio);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let unsubscribe: (() => void) | undefined;
    let active = false;
    let connectedToTikTok = false;

    function stop() {
      controller.abort();
      unsubscribe?.();
    }

    function fail(message: string) {
      stop();
      clear();
      setError(message);
      setEnabled(false);
    }

    stopConnection.current = stop;

    async function initialize() {
      try {
        const response = await fetch('/api/chat-voice/session', {
          method: 'POST',
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]),
        });
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          fail('Tu sesión cambió. Inicia sesión nuevamente para activar la lectura.');
          return;
        }
        if (!response.ok) throw new Error('No se pudo iniciar el lector.');
        const session = parseChatVoiceSession(await response.json());
        if (controller.signal.aborted) return;
        if (!session) throw new Error('El servidor no devolvió una sesión válida.');

        unsubscribe = subscribeToLiveStatus(
          getSessionEventsUrl(window.location.origin, session),
          {
            onConnection(connection) {
              if (connection === 'connected') return;
              active = connectedToTikTok = false;
              clear();
              setState(connection);
            },
            onStatus(status) {
              connectedToTikTok = status.state === 'connected';
              if (active) setState(connectedToTikTok ? 'reading' : 'waiting');
              if (!connectedToTikTok) clear();
            },
            onEvent(event) {
              if (!event || typeof event !== 'object') return;
              if ('type' in event && event.type === 'chat-audience-changed') {
                clear();
                return;
              }
              if ('type' in event && event.type === 'chat-source' && 'active' in event) {
                active = event.active === true;
                if (!active) {
                  clear();
                  setState('occupied');
                } else {
                  setState(connectedToTikTok ? 'reading' : 'waiting');
                }
                return;
              }
              const comment =
                active && connectedToTikTok ? parseChatComment(event) : null;
              if (comment) read(comment);
            },
            onSessionExpired() {
              fail('Se cerró la sesión de eventos. Vuelve a activar la lectura.');
            },
          },
        );
      } catch {
        if (!controller.signal.aborted) {
          fail('No pudimos iniciar la lectura. Revisa la conexión y vuelve a intentar.');
        }
      }
    }

    void initialize();
    return () => {
      stop();
      stopConnection.current = null;
      clear();
    };
  }, [enabled]);

  return {
    enabled,
    error,
    reading: enabled && state === 'reading',
    status: enabled ? readerLabels[state] : 'Lectura apagada.',
    start() {
      setError('');
      setState('connecting');
      setEnabled(true);
    },
    stop() {
      stopConnection.current?.();
      clearAudio();
      setEnabled(false);
    },
  };
}
