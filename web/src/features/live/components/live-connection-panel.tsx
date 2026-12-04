'use client';

import { useActionState, useState } from 'react';
import { useStudioLive } from '../../studio/live-session-provider';
import { initialSaveState, normalizeTikTokUsername } from '../settings';
import { saveLiveSettings } from '../settings-actions';
import styles from '../../studio/studio.module.css';

export function LiveConnectionPanel({ initialUsername }: { initialUsername: string }) {
  const [username, setUsername] = useState(initialUsername);
  const [saveState, saveAction, saving] = useActionState(
    saveLiveSettings,
    initialSaveState,
  );
  const { pendingCommand, runCommand, isReady } = useStudioLive();
  const busy = pendingCommand !== null || !isReady;

  return (
    <section className={styles.card} aria-label="Conexión con TikTok LIVE">
      <h2>Cuenta de TikTok</h2>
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
        <p id="username-hint">
          Guarda el usuario para tu próximo directo. Para quitarlo, deja el campo vacío y
          guarda.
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
    </section>
  );
}
