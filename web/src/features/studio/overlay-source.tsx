'use client';

import { useRef, useState } from 'react';
import styles from './studio.module.css';

export function OverlaySource({
  url,
  openLabel,
  privateLink = false,
}: {
  url: string;
  openLabel: string;
  privateLink?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState('');

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Enlace copiado.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setNotice('Copia el enlace seleccionado.');
    }
  }

  return (
    <div className={styles.source}>
      <label>
        {privateLink
          ? 'Enlace privado para LIVE Studio u OBS'
          : 'Enlace para LIVE Studio u OBS'}
        <input
          ref={input}
          value={url}
          readOnly
          onFocus={(event) => event.target.select()}
        />
      </label>
      <div className={styles.actions}>
        <button className="primary-link" type="button" onClick={copyLink}>
          Copiar enlace
        </button>
        <a className="secondary-link" href={url} target="_blank" rel="noreferrer">
          {openLabel}
        </a>
      </div>
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
