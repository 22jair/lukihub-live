'use client';

import { useEffect, useRef, useState } from 'react';
import { loadAudioLibrary, sendAudioLibraryAction } from './api';
import type { AudioAsset } from './model';
import styles from './audio-library.module.css';

export function AudioLibraryPanel() {
  const [assets, setAssets] = useState<AudioAsset[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [previewName, setPreviewName] = useState('');
  const preview = useRef<HTMLAudioElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let refreshing = false;
    async function refresh() {
      if (refreshing || document.hidden || controller.signal.aborted) return;
      refreshing = true;
      try {
        const library = await loadAudioLibrary(controller.signal);
        if (controller.signal.aborted) return;
        setAssets(library);
        setLoadError('');
      } catch (cause) {
        if (!controller.signal.aborted)
          setLoadError(
            cause instanceof Error ? cause.message : 'No pudimos cargar tus audios.',
          );
      } finally {
        refreshing = false;
      }
    }
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [revision]);

  useEffect(() => {
    const player = preview.current;
    return () => {
      request.current?.abort();
      player?.pause();
    };
  }, []);

  async function run(action: 'upload' | 'listen', form: FormData, fileName = '') {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await sendAudioLibraryAction(action, controller.signal, form);
      if (controller.signal.aborted) return;
      if (action === 'upload') {
        setNotice(
          'Audio guardado en tu biblioteca. Ya puedes asignarlo a un sticker o regalo.',
        );
        setRevision((value) => value + 1);
      } else if (preview.current) {
        setPreviewName(fileName);
        preview.current.src = result.url;
        preview.current.volume = 0.65;
        await preview.current.play().catch(() => {
          if (!controller.signal.aborted)
            setNotice('Pulsa reproducir en el control de audio.');
        });
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : 'No pudimos completar la acción.',
        );
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className={styles.card} aria-label="Biblioteca de audios" aria-busy={busy}>
      <div className={styles.heading}>
        <div>
          <h2>Tu biblioteca</h2>
          <p>Archivos MP3 de hasta 2 MB. Sube cada sonido una sola vez y reutilízalo.</p>
        </div>
        <label className={styles.upload}>
          <span aria-hidden="true">＋</span> Subir MP3
          <input
            type="file"
            accept=".mp3,audio/mpeg"
            aria-label="Subir MP3"
            disabled={busy || assets === null}
            onChange={(event) => {
              const input = event.currentTarget;
              const clip = input.files?.[0];
              if (!clip) return;
              const form = new FormData();
              form.set('clip', clip);
              input.value = '';
              void run('upload', form);
            }}
          />
        </label>
      </div>
      {loadError ? (
        <div className={styles.error}>
          <p role="alert">{loadError}</p>
          <button
            className="secondary-link"
            type="button"
            onClick={() => setRevision((value) => value + 1)}
          >
            Reintentar
          </button>
        </div>
      ) : assets === null ? (
        <p role="status">Cargando tus audios…</p>
      ) : assets.length === 0 ? (
        <p className={styles.empty}>Tu biblioteca está vacía. Sube tu primer MP3.</p>
      ) : null}
      {assets && assets.length > 0 ? (
        <>
          <p className={styles.count}>
            {assets.length === 1 ? '1 audio' : `${assets.length} audios`}
          </p>
          <ul className={styles.library}>
            {assets.map((asset) => (
              <li key={asset.path}>
                <span>{asset.fileName}</span>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Escuchar ${asset.fileName}`}
                  onClick={() => {
                    const form = new FormData();
                    form.set('path', asset.path);
                    preview.current?.pause();
                    void run('listen', form, asset.fileName);
                  }}
                >
                  Escuchar
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <div hidden={!previewName} className={styles.preview}>
        <p>Escuchando: {previewName}</p>
        <audio
          ref={preview}
          controls
          preload="none"
          aria-label={`Escuchar ${previewName}`}
        />
      </div>
      <div aria-live="polite">
        {busy ? <p role="status">Procesando audio…</p> : null}
        {notice ? <p role="status">{notice}</p> : null}
        {error ? (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        ) : null}
      </div>
    </section>
  );
}
