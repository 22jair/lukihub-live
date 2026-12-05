'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DEMO_EMOTE, getEmoteKey } from '../model';
import type { DetectedEmote } from '../model';
import { sendSoundAction, useSoundSettings } from './use-sound-settings';
import { SoundForm } from './sound-rule-form';
import { EmoteList } from './emote-list';
import styles from './emote-sounds.module.css';

function debugUrl(sourceUrl: string) {
  const url = new URL(sourceUrl);
  url.searchParams.set('debug', '1');
  return url.href;
}

export function EmoteSoundsPanel({ sourceUrl }: { sourceUrl: string }) {
  const [revision, setRevision] = useState(0);
  const { settings, loadError, syncId, setSyncId } = useSoundSettings(revision);
  const [selection, setSelection] = useState('');
  const [removedStickers, setRemovedStickers] = useState<string[]>([]);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);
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
  const selectedKey = emotes.has(selection) ? selection : '';
  const emote = emotes.get(selectedKey);
  const rule = rules.get(selectedKey);
  const ready = settings?.audioReady ?? false;
  const removableKeys = [...emotes.keys()].filter((key) => key !== 'demo:demo');
  const checked = new Set(checkedKeys.filter((key) => emotes.has(key)));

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
    if (emote) {
      form.set('creatorId', emote.creatorId);
      form.set('emoteId', emote.id);
    }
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
      } else if (action === 'sync-start' || action === 'sync-stop') {
        setSyncId(result.syncing ? String(form.get('syncId')) : '');
        setRevision((value) => value + 1);
      } else if (action === 'remove-emotes') {
        const removed = form.getAll('emoteKey').map(String);
        if (removed.includes(selectedKey)) {
          selectEmote('');
        }
        setRemovedStickers((keys) => [...keys, ...removed]);
        setCheckedKeys([]);
        setRevision((value) => value + 1);
        const title =
          removed.length === 1
            ? 'Sticker quitado'
            : `${removed.length} stickers quitados`;
        if (result.synced)
          toast.success(title, {
            description: 'Tus archivos siguen en Mis audios.',
          });
        else
          toast.warning(title, {
            description: 'La fuente actualizará la configuración al reconectar.',
          });
      } else if (action === 'save' || action === 'delete') {
        setRevision((value) => value + 1);
        const title =
          action === 'save' ? 'Sonido asignado al sticker' : 'Regla eliminada';
        if (result.synced) toast.success(title);
        else
          toast.warning(title, {
            description: 'La fuente actualizará la configuración al reconectar.',
          });
      } else {
        setNotice('Prueba enviada a la fuente de audio activa.');
      }
      return true;
    } catch (cause) {
      if (!controller.signal.aborted) {
        const message =
          cause instanceof Error ? cause.message : 'No pudimos completar la acción.';
        if (action === 'remove-emotes')
          toast.error('No pudimos quitar los stickers', { description: message });
        else if (action === 'sync-start' || action === 'sync-stop')
          toast.warning('No pudimos cambiar la sincronización', { description: message });
        else setError(message);
      }
      return false;
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function selectEmote(key: string) {
    preview.current?.pause();
    setPreviewUrl('');
    setSelection(key);
  }

  function toggleSync() {
    const form = new FormData();
    form.set('syncId', syncId || crypto.randomUUID());
    void run(syncId ? 'sync-stop' : 'sync-start', form);
  }

  function removeSelected(keys: string[]) {
    if (!keys.length) return;
    const title =
      keys.length === 1
        ? '¿Quitar este sticker?'
        : `¿Quitar estos ${keys.length} stickers?`;
    if (
      !window.confirm(
        `${title} Se quitarán sus reglas de sonido y no volverán a aparecer automáticamente. Tus archivos MP3 seguirán en Mis audios.`,
      )
    )
      return;
    const form = new FormData();
    keys.forEach((key) => form.append('emoteKey', key));
    void run('remove-emotes', form);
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
          <div className={styles.stickerHeading}>
            <div>
              <h2>Mis stickers</h2>
              <p className={styles.hint} role="status">
                {syncId
                  ? 'Buscando stickers nuevos en el chat del LIVE.'
                  : 'Sincronización desactivada.'}
              </p>
            </div>
            <button
              className={syncId ? 'secondary-link' : 'primary-link'}
              type="button"
              disabled={busy || !settings}
              onClick={toggleSync}
            >
              {syncId ? 'Detener sincronización' : 'Sincronizar stickers'}
            </button>
          </div>
          {settings?.status.state === 'connected' && !settings.creatorIdentified && (
            <p role="status">TikTok aún no ha identificado al creador de este LIVE.</p>
          )}
          {loadError && (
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
          )}
          <EmoteList
            emotes={emotes}
            rules={rules}
            selectedKey={selectedKey}
            checked={checked}
            disabled={busy || !settings}
            onSelect={selectEmote}
            onCheck={(key, selected) =>
              setCheckedKeys((keys) =>
                selected ? [...keys, key] : keys.filter((item) => item !== key),
              )
            }
            onCheckAll={(selected) => setCheckedKeys(selected ? removableKeys : [])}
          />
          {checked.size > 0 && (
            <div className={styles.selectionBar}>
              <span role="status">
                {checked.size === 1
                  ? '1 sticker marcado para quitar'
                  : `${checked.size} stickers marcados para quitar`}
              </span>
              <button
                className={styles.remove}
                type="button"
                disabled={busy}
                onClick={() => removeSelected([...checked])}
              >
                Quitar seleccionados
              </button>
            </div>
          )}
          {settings && emote ? (
            <>
              <SoundForm
                key={selectedKey + JSON.stringify(rule)}
                assets={settings.assets}
                emote={emote}
                {...{ rule, ready, busy, run }}
              />
              {emote.id !== 'demo' && (
                <button
                  className={styles.remove}
                  type="button"
                  disabled={busy}
                  onClick={() => removeSelected([selectedKey])}
                >
                  Quitar sticker
                </button>
              )}
            </>
          ) : settings ? (
            <p className={styles.editorHint}>
              Pulsa un sticker para configurar su sonido. Usa las casillas para quitarlos.
            </p>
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
        <p className={styles.hint}>
          Elige quién activa cada sonido al editar el sticker. La opción Público permite
          que lo active cualquiera.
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
          {settings && !ready && (
            <button
              className="secondary-link"
              type="button"
              disabled={busy}
              onClick={() => setRevision((value) => value + 1)}
            >
              Actualizar estado
            </button>
          )}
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
