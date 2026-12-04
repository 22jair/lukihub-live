'use client';

import { useEffect, useRef, useState } from 'react';
import { describeCommandError, getSessionEventsUrl, sendLiveCommand } from './api';
import { createJarUrl, getOrCreateBrowserSession } from './browser-session';
import type {
  BackendConnection,
  BrowserSession,
  LiveCommand,
  LiveStatus,
} from './protocol';
import { subscribeToLiveStatus } from './status-connection';

interface ReadySession {
  credentials: BrowserSession;
  jarUrl: string;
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
        const credentials = await getOrCreateBrowserSession(controller.signal);

        if (controller.signal.aborted) {
          return;
        }

        setReady({
          credentials,
          jarUrl: createJarUrl(credentials, window.location.origin),
        });
        unsubscribe = subscribeToLiveStatus(
          getSessionEventsUrl(window.location.hostname, credentials),
          {
            onStatus: setStatus,
            onConnection: (nextConnection) => {
              setConnection(nextConnection);
              if (nextConnection !== 'connected') {
                setStatus(null);
              }
            },
          },
        );
      } catch (cause) {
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
      await sendLiveCommand(ready.credentials, command, username, controller.signal);

      if (!controller.signal.aborted && command === 'simulate') {
        setNotice('Regalo de prueba enviado solo a tu jarra. Debe estar abierta.');
      }
      if (!controller.signal.aborted && command === 'clear') {
        setNotice('Se vaciaron las fuentes de tu jarra.');
      }
    } catch (cause) {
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
    jarUrl: ready?.jarUrl ?? null,
    retryInitialization,
  };
}
