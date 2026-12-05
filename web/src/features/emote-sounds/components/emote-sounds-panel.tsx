'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DEMO_EMOTE, getEmoteKey } from '../model';
import type { DetectedEmote } from '../model';
import { sendSoundAction, useSoundSettings } from './use-sound-settings';
import { SoundForm } from './sound-rule-form';
import styles from './emote-sounds.module.css';

function labelFor(emote: DetectedEmote) {
  if (emote.id === 'demo') return 'Sticker de prueba';
  return emote.username ? `@${emote.username} · ${emote.id}` : `Emote ${emote.id}`;
}

function debugUrl(sourceUrl: string) {
  const url = new URL(sourceUrl);
  url.searchParams.set('debug', '1');
  return url.href;
}

export function EmoteSoundsPanel({ sourceUrl }: { sourceUrl: string }) {
  const [revision, setRevision] = useState(0);
  const { settings, loadError } = useSoundSettings(revision);
  const [selection, setSelection] = useState('demo:demo');
  const [removedStickers, setRemovedStickers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const preview = useRef<HTMLAudioElement>(null);
  const request = useRef<AbortController | null>(null);
  const rules = new Map(
    settings?.rules.map((rule) => [getEmoteKey(rule.creatorId, rule.emoteId), rule]),
  );
  const emotes = new Map<string, DetectedEmote>([['demo:demo', DEMO_EMOTE]]);
  for (const emote of settings?.emotes ?? [])
    emotes.set(getEmoteKey(emote.creatorId, emote.id), emote);
  for (const [key, rule] of rules) {
    if (!emotes.has(key))
      emotes.set(key, {
        creatorId: rule.creatorId,
        id: rule.emoteId,
        image: '',
        username: '',
      });
  }
  for (const key of removedStickers) emotes.delete(key);
  const selectedKey = emotes.has(selection) ? selection : 'demo:demo';
  const emote = emotes.get(selectedKey) ?? DEMO_EMOTE;
  const rule = rules.get(selectedKey);
  const ready = settings?.audioReady ?? false;

  useEffect(() => {
    const player = preview.current;
    return () => {
      request.current?.abort();
      player?.pause();
    };
  }, []);

  async function run(action: string, form = new FormData()) {
    if (request.current) return false;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    setNotice('');
    form.set('creatorId', emote.creatorId);
    form.set('emoteId', emote.id);
    try {
      const result = await sendSoundAction(action, controller.signal, form);
      if (controller.signal.aborted) return false;
      if ((action === 'preview' || action === 'listen') && preview.current) {
        setPreviewUrl(result.url);
        preview.current.src = result.url;
        preview.current.volume = action === 'listen' ? 0.65 : (rule?.volume ?? 65) / 100;
        await preview.current
          .play()
          .catch(() => setNotice('Pulsa reproducir en el control de audio.'));
      } else if (action === 'upload') {
        setRevision((value) => value + 1);
        setNotice('Audio guardado en tu biblioteca.');
      } else if (action === 'remove-emote') {
        preview.current?.pause();
        setPreviewUrl('');
        setRemovedStickers((keys) => [...keys, selectedKey]);
        setSelection('demo:demo');
        setRevision((value) => value + 1);
        if (result.synced)
          toast.success('Sticker quitado', {
            description: 'El MP3 sigue en Mis audios.',
          });
        else
          toast.warning('Sticker quitado', {
            description: 'La fuente actualizará la configuración al reconectar.',
          });
      } else if (action === 'save' || action === 'delete') {
        setRevision((value) => value + 1);
        setNotice(
          result.synced
            ? 'Configuración guardada.'
            : 'Se guardó. La fuente actualizará la configuración al reconectar.',
        );
      } else {
        setNotice('Prueba enviada a la fuente de audio activa.');
      }
      return true;
    } catch (cause) {
      if (!controller.signal.aborted) {
        const message =
          cause instanceof Error ? cause.message : 'No pudimos completar la acción.';
        if (action === 'remove-emote')
          toast.error('No pudimos quitar el sticker', { description: message });
        else setError(message);
      }
      return false;
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function copySource() {
    try {
      await navigator.clipboard.writeText(sourceUrl);
      setNotice('Enlace de audio copiado.');
    } catch {
      setNotice('Selecciona el enlace y cópialo desde el campo.');
    }
  }

  return (
    <div className={styles.layout}>
      <div className={styles.workspace}>
        <section className={styles.card} aria-label="Biblioteca de audios">
          <div className={styles.libraryHead}>
            <div>
              <h2>Mis audios</h2>
              <p className={styles.hint}>Archivos MP3 de hasta 2 MB.</p>
            </div>
            <label className={styles.upload}>
              <span aria-hidden="true">＋</span> Subir MP3
              <input
                type="file"
                accept=".mp3,audio/mpeg"
                disabled={busy}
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
          {settings?.assets.length === 0 && (
            <p className={styles.empty}>
              Tu biblioteca está vacía. Sube tu primer sonido para asignarlo a un sticker.
            </p>
          )}
          {settings && (
            <ul className={styles.library}>
              {settings.assets.map((asset) => (
                <li key={asset.path}>
                  <span>{asset.fileName}</span>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Escuchar ${asset.fileName}`}
                    onClick={() => {
                      const form = new FormData();
                      form.set('path', asset.path);
                      void run('listen', form);
                    }}
                  >
                    Escuchar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className={styles.card} aria-label="Configurar stickers">
          <h2>Mis stickers</h2>
          <p className={styles.hint}>
            Conecta TikTok desde el panel de Live y pide a un espectador que envíe un
            sticker para añadirlo a la lista.
          </p>
          {settings?.status.state === 'connected' && !settings.creatorIdentified && (
            <p role="status">
              TikTok no devolvió un ID de creador. Los emotes de este LIVE no se pueden
              asociar todavía.
            </p>
          )}
          {loadError && (
            <p role="alert" className={styles.error}>
              {loadError}
            </p>
          )}
          <div className={styles.emotes} role="group" aria-label="Seleccionar emote">
            {[...emotes].map(([key, item]) => {
              const assigned = rules.get(key);
              const label = labelFor(item);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={key === selectedKey}
                  title={label}
                  disabled={busy}
                  onClick={() => {
                    preview.current?.pause();
                    setPreviewUrl('');
                    setSelection(key);
                  }}
                >
                  {item.image ? (
                    <img
                      src={item.image}
                      referrerPolicy="no-referrer"
                      alt=""
                      width={44}
                      height={44}
                      loading="lazy"
                    />
                  ) : (
                    <span aria-hidden="true" className={styles.thumbnail}>
                      {item.id === 'demo' ? '♪' : '✦'}
                    </span>
                  )}
                  <span>{label}</span>
                  {assigned && (
                    <small>{assigned.enabled ? 'Con audio' : 'En pausa'}</small>
                  )}
                </button>
              );
            })}
          </div>
          {settings ? (
            <>
              <SoundForm
                key={selectedKey + JSON.stringify(rule)}
                assets={settings.assets}
                {...{ rule, ready, busy, run }}
              />
              {emote.id !== 'demo' && (
                <button
                  className={styles.remove}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        '¿Quitar este sticker de Mis stickers? No volverá a aparecer automáticamente. Si tiene un sonido asignado, el MP3 seguirá en tu biblioteca.',
                      )
                    )
                      void run('remove-emote');
                  }}
                >
                  Quitar sticker
                </button>
              )}
            </>
          ) : (
            <p role="status">Cargando configuración…</p>
          )}
          <audio ref={preview} controls hidden={!previewUrl} preload="none" />
        </section>
      </div>
      <aside className={styles.source} aria-label="Fuente de audio">
        <h2>Fuente de audio</h2>
        <p className={styles.hint}>
          Pega el enlace en LIVE Studio y activa el sonido de la fuente. En OBS, añádelo
          como fuente de navegador.
        </p>
        <p data-ready={ready} className={styles.state} role="status">
          {ready ? 'Fuente de audio conectada' : 'En espera de una fuente de audio'}
        </p>
        <label className={styles.select}>
          Enlace privado
          <input
            readOnly
            value={sourceUrl}
            className={styles.url}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
        <div className={styles.actions}>
          <button className="secondary-link" type="button" onClick={copySource}>
            Copiar enlace
          </button>
          <a
            className="secondary-link"
            href={debugUrl(sourceUrl)}
            target="_blank"
            rel="noreferrer"
          >
            Abrir prueba en navegador
          </a>
        </div>
        <hr />
        <p className={styles.hint}>
          Asigna un MP3 al sticker de prueba y abre la fuente para simular un envío sin
          estar en TikTok.
        </p>
        <button
          className="secondary-link"
          type="button"
          disabled={!ready || busy || !rules.get('demo:demo')?.enabled}
          onClick={() => void run('simulate')}
        >
          Simular sticker de prueba
        </button>
      </aside>
      <div className={styles.feedback} aria-live="polite">
        {notice && <p>{notice}</p>}
        {error && (
          <p role="alert" className={styles.error}>
            {error}{' '}
            <button type="button" onClick={() => setError('')}>
              Cerrar
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
