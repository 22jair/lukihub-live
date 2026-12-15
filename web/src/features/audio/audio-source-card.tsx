'use client';

import { useState } from 'react';
import styles from './audio-workspace.module.css';

export function AudioSourceCard({ sourceUrl }: { sourceUrl: string }) {
  const [message, setMessage] = useState('');
  const debugUrl = new URL(sourceUrl);
  debugUrl.searchParams.set('debug', '1');

  async function copy() {
    try {
      await navigator.clipboard.writeText(sourceUrl);
      setMessage('Enlace copiado.');
    } catch {
      setMessage('Selecciona el enlace y cópialo desde el campo.');
    }
  }

  return (
    <section className={styles.sourceCard} aria-labelledby="audio-source-title">
      <h2 id="audio-source-title">Un enlace para todo el audio</h2>
      <p>
        Úsalo una sola vez en LIVE Studio u OBS. Reproduce los sonidos de stickers,
        regalos y las voces del catálogo. Los regalos tienen su propia cola y pueden sonar
        junto a una voz o un sticker.
      </p>
      <label htmlFor="shared-audio-url">Enlace privado de la fuente</label>
      <input
        id="shared-audio-url"
        value={sourceUrl}
        readOnly
        onFocus={(event) => event.currentTarget.select()}
      />
      <div className={styles.sourceActions}>
        <button type="button" className="primary-link" onClick={() => void copy()}>
          Copiar enlace
        </button>
        <a
          className="secondary-link"
          href={debugUrl.href}
          target="_blank"
          rel="noreferrer"
        >
          Abrir prueba en navegador
        </a>
      </div>
      {message && <p role="status">{message}</p>}
      <p className={styles.sourceHelp}>
        En LIVE Studio, añádelo como fuente Enlace y habilita su audio. En OBS, usa una
        fuente de navegador. Cierra la pestaña de prueba al terminar para liberar la
        reproducción.
      </p>
    </section>
  );
}
