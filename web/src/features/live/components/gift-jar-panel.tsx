'use client';

import Link from 'next/link';
import { OverlayResolutionGuide } from '../../../components/overlay-resolution-guide';
import { GIFT_JAR_SIZE } from '../../catalog/overlays';
import { useStudioLive } from '../../studio/live-session-provider';
import { OverlaySource } from '../../studio/overlay-source';
import { studioConnections } from '../../studio/routes';
import styles from '../../studio/studio.module.css';

export function GiftJarPanel({ jarUrl }: { jarUrl: string }) {
  const { pendingCommand, notice, runCommand, isReady } = useStudioLive();
  const busy = pendingCommand !== null || !isReady;
  const diagnosticUrl = new URL(jarUrl);
  diagnosticUrl.searchParams.set('debug', '1');

  return (
    <section className={styles.card} aria-label="Configurar jarra de regalos">
      <OverlaySource url={jarUrl} openLabel="Abrir mi jarra" privateLink />
      <p>
        Envía un regalo de prueba a la fuente de transmisión después de añadirla a LIVE
        Studio u OBS.
      </p>
      <div className={styles.actions}>
        <button
          className="secondary-link"
          type="button"
          disabled={busy}
          onClick={() => void runCommand('simulate')}
        >
          Enviar regalo de prueba
        </button>
        <button
          className="secondary-link"
          type="button"
          disabled={busy}
          onClick={() => void runCommand('clear')}
        >
          Vaciar mi jarra
        </button>
      </div>
      {notice && <p role="status">{notice}</p>}
      <details className={styles.details}>
        <summary>Resolución y diagnóstico</summary>
        <OverlayResolutionGuide size={GIFT_JAR_SIZE} />
        <p>
          Si reinicias el servidor, vuelve a conectar TikTok desde{' '}
          <Link className={styles.textLink} href={studioConnections}>
            Conexiones
          </Link>
          .
        </p>
        <a
          className="secondary-link"
          href={diagnosticUrl.href}
          target="_blank"
          rel="noreferrer"
        >
          Abrir diagnóstico de la fuente
        </a>
      </details>
    </section>
  );
}
