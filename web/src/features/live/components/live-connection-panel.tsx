'use client';

import Link from 'next/link';
import { useActionState, useRef, useState } from 'react';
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
  const jarInput = useRef<HTMLInputElement>(null);
  const [copyNotice, setCopyNotice] = useState('');
  const busy = pendingCommand !== null || !isReady;
  const diagnosticUrl = jarUrl ? new URL(jarUrl) : null;
  diagnosticUrl?.searchParams.set('debug', '1');

  return (
    <section aria-label="Conexión con TikTok LIVE" className={styles.panel}>
      <div className={styles.workspace}>
        <section className={styles.card}>
          <h2>Cuenta de TikTok</h2>
          <p
            className={styles.status}
            data-active={connection === 'connected' && status?.state === 'connected'}
            role="status"
          >
            {describeLiveStatus(connection, status)}
          </p>
          <form
            id="live-settings"
            action={saveAction}
            className={styles.form}
            aria-busy={saving}
          >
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
              Guarda el usuario para tu próximo directo. Para quitarlo, deja el campo
              vacío y guarda.
            </p>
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
              type="submit"
              form="live-settings"
              disabled={saving || pendingCommand !== null}
            >
              {saving ? 'Guardando.' : 'Guardar usuario'}
            </button>
          </div>
          <p className={styles.error} role="alert">
            {error}
          </p>
          <p className={styles.notice} role="status">
            {notice}
          </p>
          {!isReady && error ? (
            <button
              className="secondary-link"
              type="button"
              onClick={retryInitialization}
            >
              Reintentar conexión
            </button>
          ) : null}
        </section>
        <Link href="/live/sonidos" className={styles.sounds}>
          <span className={styles.note} aria-hidden="true">
            ♫
          </span>
          <span>
            <strong>Sonidos de emotes</strong>
            <small>Asigna tus MP3 a los stickers del chat.</small>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      </div>
      <section className={styles.jar}>
        <h2>Jarra de regalos</h2>
        {jarUrl ? (
          <div className={styles.source}>
            <label htmlFor="jar-url">Enlace privado para LIVE Studio</label>
            <input
              id="jar-url"
              ref={jarInput}
              value={jarUrl}
              readOnly
              onFocus={(event) => event.target.select()}
            />
            <p className={styles.hint}>
              Añádelo una vez como fuente de enlace. Podrás usarlo en tus próximos
              directos.
            </p>
            <div className={styles.actions}>
              <button
                className="primary-link"
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(jarUrl);
                    setCopyNotice('Enlace copiado.');
                  } catch {
                    jarInput.current?.focus();
                    jarInput.current?.select();
                    setCopyNotice('Copia el enlace seleccionado.');
                  }
                }}
              >
                Copiar enlace
              </button>
              <a
                className="secondary-link"
                href={jarUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Abrir mi jarra
              </a>
            </div>
            {copyNotice && <p role="status">{copyNotice}</p>}
          </div>
        ) : (
          <p className={styles.hint}>Preparando tu sesión y tu enlace de jarra.</p>
        )}
        <div className={styles.tools}>
          <h3>Pruebas de la jarra</h3>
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
        </div>
        <details className={styles.details}>
          <summary>Resolución y diagnóstico</summary>
          <p className={styles.hint}>
            Los regalos usan la imagen recibida de TikTok; si no está disponible, se
            muestra un icono de respaldo. Las rachas se agregan al finalizar.
          </p>
          {jarUrl && (
            <a
              className="secondary-link"
              href={diagnosticUrl?.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir diagnóstico de la fuente
            </a>
          )}
          <OverlayResolutionGuide size={GIFT_JAR_SIZE} />
          <p className={styles.hint}>
            Tu cuenta conserva el enlace. Si reinicias el backend, vuelve a preparar la
            conexión desde este panel y pulsa Conectar LIVE; LIVE Studio conserva la misma
            URL. El contenido acumulado de la jarra todavía se guarda solo en memoria.
          </p>
        </details>
      </section>
    </section>
  );
}
