'use client';

import { useEffect, useRef, useState } from 'react';
import { describeCommandError, getSessionEventsUrl, sendLiveCommand } from './api';
import { getAccountSession } from './browser-session';
import { LiveSessionChangedError } from './protocol';
import type { BackendConnection, ViewSession, LiveCommand, LiveStatus } from './protocol';
import { studioDestination, studioLogin } from '../studio/routes';
import { subscribeToLiveStatus } from './status-connection';

interface ReadySession {
  credentials: ViewSession;
}

export function useLiveSession() {
  const [ready, setReady] = useState<ReadySession | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [connection, setConnection] = useState<BackendConnection>('connecting');
  const [pendingCommand, setPendingCommand] = useState<LiveCommand | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let unsubscribe: (() => void) | undefined;

    async function initialize() {
      try {
        const credentials = await getAccountSession(controller.signal);

        if (controller.signal.aborted) {
          return;
        }

        setReady({
          credentials,
        });
        unsubscribe = subscribeToLiveStatus(
          getSessionEventsUrl(window.location.origin, credentials),
          {
            onStatus: (nextStatus) => {
              setStatus(nextStatus);
              if (nextStatus.state === 'ended') {
                void fetch('/api/chat-voice/session', {
                  method: 'DELETE',
                  headers: { 'Cache-Control': 'no-cache' },
                  keepalive: true,
                }).catch(() => undefined);
              }
            },
            onSessionExpired: () => {
              void fetch('/api/chat-voice/session', {
                method: 'DELETE',
                keepalive: true,
              }).catch(() => undefined);
              setReady(null);
              setStatus(null);
              setAttempt((value) => value + 1);
            },
            onConnection: (nextConnection) => {
              setConnection(nextConnection);
              if (nextConnection !== 'connected') {
                setStatus(null);
              }
            },
          },
        );
      } catch (cause) {
        if (!controller.signal.aborted && cause instanceof LiveSessionChangedError) {
          window.location.assign(
            studioLogin(studioDestination(window.location.pathname), 'session-replaced'),
          );
          return;
        }
        if (!controller.signal.aborted) {
          setConnection('disconnected');
          setError(describeCommandError(cause));
        }
      }
    }

    void initialize();
    return () => {
      controller.abort();
      unsubscribe?.();
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, [attempt]);

  async function runCommand(command: LiveCommand, username = '') {
    if (!ready || activeRequest.current) {
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    setPendingCommand(command);
    setNotice('');
    setError('');

    try {
      await sendLiveCommand(command, username, controller.signal);

      if (!controller.signal.aborted && command === 'simulate') {
        setNotice('Regalo de prueba enviado solo a tu jarra. Debe estar abierta.');
      }
      if (!controller.signal.aborted && command === 'clear') {
        setNotice('Se vaciaron las fuentes de tu jarra.');
      }
    } catch (cause) {
      if (!controller.signal.aborted && cause instanceof LiveSessionChangedError) {
        window.location.assign(
          studioLogin(studioDestination(window.location.pathname), 'session-replaced'),
        );
        return;
      }
      if (!controller.signal.aborted) {
        setError(describeCommandError(cause));
      }
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setPendingCommand(null);
      }
    }
  }

  function retryInitialization() {
    setReady(null);
    setError('');
    setConnection('connecting');
    setAttempt((value) => value + 1);
  }

  return {
    status,
    connection,
    pendingCommand,
    notice,
    error,
    runCommand,
    isReady: ready !== null,
    retryInitialization,
  };
}
