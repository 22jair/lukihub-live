'use client';

import { useActionState, useState } from 'react';
import { OverlayResolutionGuide } from '../../../components/overlay-resolution-guide';
import { GIFT_JAR_SIZE } from '../../catalog/overlays';
import { describeLiveStatus } from '../protocol';
import { useLiveSession } from '../use-live-session';
import { initialSaveState, normalizeTikTokUsername } from '../settings';
import { saveLiveSettings } from '../settings-actions';
import styles from './live-connection-panel.module.css';

export function LiveConnectionPanel({
  initialUsername = '',
  permanentJarUrl = '',
}: {
  initialUsername?: string;
  permanentJarUrl?: string;
}) {
  const [username, setUsername] = useState(initialUsername);
  const [saveState, saveAction, saving] = useActionState(
    saveLiveSettings,
    initialSaveState,
  );
  const {
    status,
    connection,
    pendingCommand,
    notice,
    error,
    runCommand,
    jarUrl,
    retryInitialization,
    isReady,
  } = useLiveSession(permanentJarUrl);
  const busy = pendingCommand !== null || !isReady;
  const diagnosticUrl = jarUrl ? new URL(jarUrl) : null;
  diagnosticUrl?.searchParams.set('debug', '1');

  return (
    <section aria-label="Conexión con TikTok LIVE" className={styles.panel}>
      <p className={styles.status} role="status">
        {describeLiveStatus(connection, status)}
      </p>
      <form action={saveAction} className={styles.form} aria-busy={saving}>
        <label htmlFor="username">Usuario de TikTok</label>
        <input
          id="username"
          name="username"
          placeholder="@tu_usuario"
          maxLength={33}
          autoComplete="off"
          spellCheck={false}
          aria-describedby="username-hint"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          disabled={saving || pendingCommand !== null}
        />
        <p id="username-hint" className={styles.hint}>
          Guarda tu usuario para recuperarlo al volver a entrar. Guardar no conecta el
          LIVE. Puedes dejarlo vacío para quitarlo.
        </p>
        <div className={styles.actions}>
          <button
            className="secondary-link"
            type="submit"
            disabled={saving || pendingCommand !== null}
          >
            {saving ? 'Guardando.' : 'Guardar configuración'}
          </button>
        </div>
        {saveState.status === 'error' && !saving ? (
          <p className={styles.error} role="alert">
            {saveState.message}
          </p>
        ) : null}
        {saveState.status === 'saved' &&
        !saving &&
        saveState.username === normalizeTikTokUsername(username) ? (
          <p className={styles.notice} role="status">
            {saveState.message}
          </p>
        ) : null}
      </form>
      <div className={styles.actions}>
        <button
          className="primary-link"
          type="button"
          disabled={busy || saving || !normalizeTikTokUsername(username)}
          onClick={() => void runCommand('connect', username)}
        >
          {pendingCommand === 'connect' ? 'Conectando…' : 'Conectar LIVE'}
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
      <p className={styles.error} role="alert">
        {error}
      </p>
      <p className={styles.notice} role="status">
        {notice}
      </p>
      {!isReady && error ? (
        <button className="secondary-link" type="button" onClick={retryInitialization}>
          Reintentar conexión
        </button>
      ) : null}
      {jarUrl ? (
        <div className={styles.source}>
          <label htmlFor="jar-url">Tu enlace permanente para LIVE Studio</label>
          <input
            id="jar-url"
            value={jarUrl}
            readOnly
            onFocus={(event) => event.target.select()}
          />
          <p className={styles.hint}>
            Cópialo una sola vez. Este enlace es privado y permanece igual al volver a
            entrar.
          </p>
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
        Tu cuenta conserva el enlace. Si reinicias el backend, vuelve a preparar la
        conexión desde este panel y pulsa Conectar LIVE; LIVE Studio conserva la misma
        URL. El contenido acumulado de la jarra todavía se guarda solo en memoria.
      </p>
    </section>
  );
}
