'use client';

import Link from 'next/link';
import { describeLiveStatus } from '../live/protocol';
import { useStudioLive } from './live-session-provider';
import { studioConnections } from './routes';
import styles from './studio.module.css';

export function StudioConnectionStatus() {
  const { connection, status, error, isReady, retryInitialization } = useStudioLive();

  return (
    <div className={styles.connection}>
      <Link className={styles.connectionLink} href={studioConnections}>
        <span
          aria-hidden="true"
          data-connected={connection === 'connected' && status?.state === 'connected'}
        />
        <span>TikTok LIVE</span>
        <span className={styles.connectionDetail} role="status">
          {describeLiveStatus(connection, status)}
        </span>
      </Link>
      {error && (
        <div className={styles.connectionError} role="alert">
          {error}
          {!isReady && (
            <button type="button" onClick={retryInitialization}>
              Reintentar
            </button>
          )}
        </div>
      )}
    </div>
  );
}
