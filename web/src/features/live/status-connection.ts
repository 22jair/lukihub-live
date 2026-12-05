import { parseLiveStatus } from './protocol';
import type { BackendConnection, LiveStatus } from './protocol';

interface StatusObserver {
  onStatus: (status: LiveStatus) => void;
  onConnection: (connection: BackendConnection) => void;
  onSessionExpired?: () => void;
  onEvent?: (event: unknown) => void;
}

/** Posee un socket y su temporizador; la función devuelta libera ambos. */
export function subscribeToLiveStatus(url: string, observer: StatusObserver): () => void {
  let socket: WebSocket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let retryDelay = 1000;

  function scheduleReconnect() {
    if (disposed) {
      return;
    }

    observer.onConnection('disconnected');
    timer = setTimeout(connect, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 10_000);
  }

  function connect() {
    if (disposed) {
      return;
    }

    try {
      socket = new WebSocket(url);
    } catch {
      scheduleReconnect();
      return;
    }

    const currentSocket = socket;

    currentSocket.onopen = () => {
      if (!disposed) {
        retryDelay = 1000;
        observer.onConnection('connected');
      }
    };

    currentSocket.onmessage = (message) => {
      if (disposed || typeof message.data !== 'string') {
        return;
      }

      let event: unknown;

      try {
        event = JSON.parse(message.data);
      } catch {
        return;
      }

      const status = parseLiveStatus(event);

      if (status) {
        observer.onStatus(status);
      } else {
        observer.onEvent?.(event);
      }
    };

    currentSocket.onerror = () => currentSocket.close();
    currentSocket.onclose = (event) => {
      if (disposed) return;
      if (event?.code === 4401 && observer.onSessionExpired) {
        observer.onConnection('disconnected');
        observer.onSessionExpired();
        return;
      }
      scheduleReconnect();
    };
  }

  observer.onConnection('connecting');
  connect();

  return () => {
    disposed = true;
    clearTimeout(timer);

    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      socket.close();
    }
  };
}
