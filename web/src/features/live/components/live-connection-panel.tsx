'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { OverlayResolutionGuide } from '../../../components/overlay-resolution-guide';
import { GIFT_JAR_SIZE } from '../../catalog/overlays';
import { describeLiveStatus } from '../protocol';
import { useLiveSession } from '../use-live-session';
import styles from './live-connection-panel.module.css';

export function LiveConnectionPanel() {
  const [username, setUsername] = useState('');
  const {
    status,
    connection,
    pendingCommand,
    notice,
    error,
    runCommand,
    jarUrl,
    retryInitialization,
  } = useLiveSession();
  const busy = pendingCommand !== null || !jarUrl;
  const diagnosticUrl = jarUrl ? new URL(jarUrl) : null;
  diagnosticUrl?.searchParams.set('debug', '1');

  function handleConnect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runCommand('connect', username);
  }

  return (
    <section aria-label="Conexión con TikTok LIVE" className={styles.panel}>
      <p className={styles.status} role="status">
        {describeLiveStatus(connection, status)}
      </p>
      <form onSubmit={handleConnect} className={styles.form} aria-busy={busy}>
        <label htmlFor="username">Usuario de TikTok</label>
        <input
          id="username"
          name="username"
          placeholder="@tu_usuario"
          maxLength={33}
          autoComplete="off"
          spellCheck={false}
          required
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          disabled={busy}
        />
        <div className={styles.actions}>
          <button className="primary-link" type="submit" disabled={busy}>
            {pendingCommand === 'connect' ? 'Conectando…' : 'Conectar'}
          </button>
          <button
            className="secondary-link"
            type="button"
            disabled={busy}
            onClick={() => void runCommand('disconnect')}
          >
            Desconectar
          </button>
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
      </form>
      <p className={styles.error} role="alert">
        {error}
      </p>
      <p className={styles.notice} role="status">
        {notice}
      </p>
      {!jarUrl && error ? (
        <button className="secondary-link" type="button" onClick={retryInitialization}>
          Reintentar conexión
        </button>
      ) : null}
      {jarUrl ? (
        <div className={styles.source}>
          <label htmlFor="jar-url">Tu enlace para LIVE Studio</label>
          <input
            id="jar-url"
            value={jarUrl}
            readOnly
            onFocus={(event) => event.target.select()}
          />
          <a
            className="primary-link"
            href={jarUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir mi jarra
          </a>
          <a
            className="secondary-link"
            href={diagnosticUrl?.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir diagnóstico de la fuente
          </a>
        </div>
      ) : (
        <p className={styles.hint}>Preparando tu sesión y tu enlace de jarra.</p>
      )}
      <p className={styles.hint}>
        Los regalos usan la imagen recibida de TikTok; si no está disponible, se muestra
        un icono de respaldo. Las rachas se agregan al finalizar.
      </p>
      <OverlayResolutionGuide size={GIFT_JAR_SIZE} />
      <p className={styles.hint}>
        Esta pestaña tiene su propia conexión. Otro navegador o una pestaña nueva puede
        conectar otro LIVE. El mismo enlace recupera los regalos acumulados de su sesión,
        también al abrirlo en LIVE Studio. La sesión se pierde al reiniciar el backend.
      </p>
    </section>
  );
}
