'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { audienceLabel } from '../audience/label';
import type { Gift } from '../gifts/model';
import type { AudioAsset } from '../audio-library/model';
import { studioAudioLibrary } from '../studio/routes';
import type { GiftSoundRule } from './model';
import { GiftSoundForm } from './gift-sound-form';
import { GiftPicker } from './gift-picker';
import { GiftArtwork } from './gift-artwork';
import { GiftSoundIcon } from './gift-sound-icon';
import styles from './gift-sounds.module.css';

interface Settings {
  assets: AudioAsset[];
  rules: GiftSoundRule[];
}

async function requestSettings(
  signal: AbortSignal,
  action?: string,
  form = new FormData(),
) {
  form.set('action', action ?? '');
  const response = await fetch('/api/gift-sounds', {
    ...(action ? { method: 'POST', body: form } : {}),
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || 'No pudimos cargar los sonidos de regalos.');
  return result;
}

export function GiftSoundsPanel({
  gifts,
  initialGiftId = '',
}: {
  gifts: Gift[];
  initialGiftId?: string;
}) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [selection, setSelection] = useState(initialGiftId);
  const [adding, setAdding] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [previewName, setPreviewName] = useState('');
  const preview = useRef<HTMLAudioElement>(null);
  const mutation = useRef<AbortController | null>(null);
  const editor = useRef<HTMLElement>(null);
  const giftMap = new Map(gifts.map((gift) => [gift.id, gift]));
  const assets = new Map(settings?.assets.map((asset) => [asset.path, asset.fileName]));
  const selectedId = selection || settings?.rules[0]?.giftId || '';
  const gift = giftMap.get(selectedId);
  const rule = settings?.rules.find((item) => item.giftId === selectedId);
  const configuredIds = new Set(settings?.rules.map((item) => item.giftId));
  const activeCount =
    settings?.rules.filter((item) => item.enabled && item.volume > 0).length ?? 0;

  useEffect(() => {
    const controller = new AbortController();
    void requestSettings(controller.signal, 'initialize').catch(() => {
      if (!controller.signal.aborted)
        toast.warning(
          'No pudimos preparar la fuente. Puedes configurar sonidos e intentar la prueba después.',
        );
    });
    const player = preview.current;
    return () => {
      controller.abort();
      mutation.current?.abort();
      player?.pause();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let refreshing = false;
    async function refresh() {
      if (refreshing || document.hidden || controller.signal.aborted) return;
      refreshing = true;
      try {
        const data: Settings = await requestSettings(controller.signal);
        if (!controller.signal.aborted) {
          setSettings(data);
          setLoadError('');
        }
      } catch (cause) {
        if (!controller.signal.aborted)
          setLoadError(
            cause instanceof Error ? cause.message : 'No pudimos cargar los sonidos.',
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

  function selectGift(id: string) {
    preview.current?.pause();
    setPreviewName('');
    setSelection(id);
    setAdding(false);
    setError('');
    editor.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function run(action: string, form = new FormData()) {
    if (mutation.current || !gift) return false;
    const controller = new AbortController();
    mutation.current = controller;
    form.set('giftId', gift.id);
    setBusy(true);
    setError('');
    try {
      const result = await requestSettings(controller.signal, action, form);
      if (controller.signal.aborted) return false;
      if (action === 'preview' && preview.current) {
        setPreviewName(gift.name);
        preview.current.src = result.url;
        preview.current.volume = result.volume / 100;
        await preview.current.play().catch(() => {
          if (!controller.signal.aborted)
            toast.info('Pulsa reproducir en el control de audio.');
        });
      } else if (action === 'test')
        toast.success('Prueba enviada a la fuente de audio activa.');
      else {
        preview.current?.pause();
        setPreviewName('');
        if (action === 'delete') setSelection('');
        setRevision((value) => value + 1);
        const message =
          action === 'save' ? 'Sonido asignado al regalo' : 'Sonido quitado';
        if (result.synced) toast.success(message);
        else
          toast.warning(message, {
            description: 'La fuente actualizará la configuración al reconectar.',
          });
      }
      return true;
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error ? cause.message : 'No pudimos completar la acción.',
        );
      return false;
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className={styles.workspace}>
      <div className={styles.toolbar}>
        <div className={styles.workspaceTitle}>
          <h2>Tus regalos</h2>
          {settings ? (
            <span className={styles.count}>{settings.rules.length}</span>
          ) : null}
          <span className={styles.activeSummary}>
            {activeCount} {activeCount === 1 ? 'sonido activo' : 'sonidos activos'}
          </span>
        </div>
        <button
          type="button"
          className={styles.primaryButton}
          disabled={!settings || busy}
          onClick={() => setAdding(true)}
        >
          <GiftSoundIcon name="plus" /> Añadir regalo
        </button>
      </div>
      {loadError ? (
        <div className={styles.loadError}>
          <p role="alert">{loadError}</p>
          <button
            type="button"
            className={styles.textButton}
            onClick={() => setRevision((value) => value + 1)}
          >
            Reintentar
          </button>
        </div>
      ) : null}
      {!settings ? (
        !loadError ? (
          <div className={styles.loading} role="status">
            Cargando tus sonidos…
          </div>
        ) : null
      ) : settings.rules.length === 0 && !gift ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>
            <GiftSoundIcon name="gift" />
            <span>
              <GiftSoundIcon name="music" />
            </span>
          </div>
          <span className={styles.eyebrow}>DALE SONIDO A TU LIVE</span>
          <h3>Cada regalo, su propio sonido</h3>
          <p>
            Elige un regalo y asígnale un audio de tu biblioteca.
            <br />
            Nosotros lo hacemos sonar cuando llegue a tu LIVE.
          </p>
          <button
            type="button"
            className={styles.primaryButton}
            onClick={() => setAdding(true)}
          >
            <GiftSoundIcon name="plus" /> Añadir primer regalo
          </button>
          <div className={styles.emptySteps}>
            <span>
              <b>1</b> Elige un regalo
            </span>
            <span>
              <b>2</b> Asigna un audio
            </span>
            <span>
              <b>3</b> Define su audiencia
            </span>
          </div>
        </div>
      ) : (
        <div className={styles.layout}>
          <section className={styles.ruleList} aria-label="Mis regalos con sonido">
            <span className={styles.listCaption}>REGALOS CONFIGURADOS</span>
            <ul>
              {settings.rules.map((item) => (
                <li key={item.giftId}>
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={selectedId === item.giftId}
                    onClick={() => selectGift(item.giftId)}
                  >
                    <GiftArtwork gift={giftMap.get(item.giftId)} />
                    <span className={styles.ruleInfo}>
                      <strong>
                        {giftMap.get(item.giftId)?.name ?? `Regalo ${item.giftId}`}
                      </strong>
                      <span className={styles.fileName}>
                        {assets.get(item.path) ?? 'Audio de biblioteca'}
                      </span>
                      <small>{audienceLabel(item)}</small>
                    </span>
                    <span
                      className={styles.stateDot}
                      data-state={
                        !item.enabled ? 'paused' : item.volume === 0 ? 'muted' : 'active'
                      }
                      title={
                        !item.enabled
                          ? 'En pausa'
                          : item.volume === 0
                            ? 'Silenciado'
                            : 'Activo'
                      }
                    >
                      <span className={styles.srOnly}>
                        {!item.enabled
                          ? 'En pausa'
                          : item.volume === 0
                            ? 'Silenciado'
                            : 'Activo'}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {gift && !rule ? (
              <div className={styles.draft}>
                <GiftArtwork gift={gift} />
                <span>
                  <strong>{gift.name}</strong>
                  <small>Nueva asignación</small>
                </span>
              </div>
            ) : null}
            <button
              type="button"
              className={styles.addAnother}
              disabled={busy}
              onClick={() => setAdding(true)}
            >
              <GiftSoundIcon name="plus" /> Añadir otro regalo
            </button>
            <div className={styles.libraryNote}>
              <GiftSoundIcon name="library" />
              <p>
                Todos tus sonidos en un lugar.
                <Link href={studioAudioLibrary}>
                  Ir a Mis audios <span aria-hidden="true">↗</span>
                </Link>
              </p>
            </div>
          </section>
          <section
            ref={editor}
            className={styles.editor}
            aria-label="Configurar sonido del regalo"
          >
            {gift ? (
              <GiftSoundForm
                key={gift.id + JSON.stringify(rule)}
                gift={gift}
                rule={rule}
                assets={settings.assets}
                busy={busy || Boolean(loadError)}
                run={run}
              />
            ) : (
              <div className={styles.noResults}>
                <GiftSoundIcon name="gift" />
                <h3>Selecciona un regalo</h3>
                <p>Elige uno de la lista para configurar su sonido.</p>
              </div>
            )}
            {error ? (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            ) : null}
          </section>
        </div>
      )}
      <div hidden={!previewName} className={styles.preview}>
        <GiftSoundIcon name="music" />
        <span>Escuchando: {previewName}</span>
        <audio
          ref={preview}
          controls
          preload="none"
          aria-label={`Sonido de ${previewName}`}
        />
      </div>
      {adding && settings ? (
        <GiftPicker
          gifts={gifts}
          configuredIds={configuredIds}
          onSelect={selectGift}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </div>
  );
}
