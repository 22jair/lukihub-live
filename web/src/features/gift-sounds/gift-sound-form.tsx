import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { AudienceFields, useAudienceEditor } from '../audience/audience-fields';
import type { AudioAsset } from '../audio-library/model';
import type { Gift } from '../gifts/model';
import { studioAudioLibrary } from '../studio/routes';
import type { GiftSoundRule } from './model';
import { GiftArtwork } from './gift-artwork';
import { GiftSoundIcon } from './gift-sound-icon';
import styles from './gift-sounds.module.css';

export function GiftSoundForm({
  gift,
  rule,
  assets,
  busy,
  run,
}: {
  gift: Gift;
  rule?: GiftSoundRule;
  assets: AudioAsset[];
  busy: boolean;
  run: (action: string, form?: FormData) => Promise<boolean>;
}) {
  const [volume, setVolume] = useState(rule?.volume ?? 65);
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const audience = useAudienceEditor(rule);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!audience.valid) return;
    void run('save', new FormData(event.currentTarget));
  }
  return (
    <form onSubmit={save} className={styles.editorForm}>
      <div className={styles.editorHeading}>
        <GiftArtwork gift={gift} large />
        <div>
          <span className={styles.eyebrow}>CONFIGURACIÓN DEL SONIDO</span>
          <h2>{gift.name}</h2>
          <p>
            {gift.coins} {gift.coins === 1 ? 'moneda' : 'monedas'}{' '}
            <span aria-hidden="true">·</span> ID {gift.id}
          </p>
        </div>
      </div>
      <fieldset disabled={busy} className={styles.form}>
        <legend className={styles.srOnly}>Sonido de {gift.name}</legend>
        <section className={styles.formSection} aria-labelledby="gift-audio-label">
          <div className={styles.sectionHeading}>
            <label id="gift-audio-label" htmlFor="gift-audio-file">
              Audio
            </label>
            <Link
              href={studioAudioLibrary}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.libraryLink}
            >
              <GiftSoundIcon name="library" /> Abrir biblioteca{' '}
              <span className={styles.srOnly}>(otra pestaña)</span>
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className={styles.audioSelect}>
            <GiftSoundIcon name="music" />
            <select
              id="gift-audio-file"
              name="path"
              required
              defaultValue={rule?.path ?? ''}
            >
              <option value="" disabled>
                {assets.length
                  ? 'Selecciona un sonido…'
                  : 'Sube tu primer MP3 a Mis audios'}
              </option>
              {assets.map((asset) => (
                <option key={asset.path} value={asset.path}>
                  {asset.fileName}
                </option>
              ))}
            </select>
          </div>
          {rule ? (
            <div className={styles.testActions}>
              <button type="button" onClick={() => void run('preview')}>
                <GiftSoundIcon name="play" /> Escuchar aquí
              </button>
              <button type="button" onClick={() => void run('test')}>
                <GiftSoundIcon name="source" /> Probar en la fuente
              </button>
              <span>Usan el sonido guardado.</span>
            </div>
          ) : (
            <p className={styles.hint}>
              Elige un MP3 de tu biblioteca. Podrás probarlo después de guardar.
            </p>
          )}
        </section>
        <section className={styles.formSection} aria-label="Reproducción">
          <div className={styles.options}>
            <label className={styles.volumeLabel}>
              <span>
                Volumen <output>{volume}%</output>
              </span>
              <input
                type="range"
                name="volume"
                min="0"
                max="100"
                value={volume}
                onChange={(event) => setVolume(event.currentTarget.valueAsNumber)}
              />
            </label>
            <label className={styles.cooldownLabel}>
              Espera entre combos
              <span className={styles.numberInput}>
                <input
                  type="number"
                  aria-label="Espera entre combos en segundos"
                  name="cooldown"
                  min="0"
                  max="30"
                  defaultValue={rule?.cooldown ?? 3}
                  required
                />
                <span>segundos</span>
              </span>
            </label>
          </div>
          <p className={styles.hint}>
            Los regalos suenan sin esperar a stickers o voces. Una reproducción por cada
            regalo del combo, en orden. La espera no descarta regalos del mismo combo. Usa
            0 segundos para escuchar también envíos independientes seguidos. Hasta 8
            segundos por sonido y 50 pendientes; si la cola se llena, se descartan los
            nuevos sonidos.
          </p>
        </section>
        <section className={styles.formSection} aria-label="Audiencia del sonido">
          <AudienceFields
            editor={audience}
            legend="Quién puede activar el sonido"
            publicHint="Cualquier espectador puede activar este sonido."
          />
        </section>
        <label className={styles.activation}>
          <span>
            <strong>Sonido activo</strong>
            <small>
              {enabled
                ? 'Listo para sonar en tu próximo LIVE.'
                : 'En pausa. Tus ajustes se conservan.'}
            </small>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-label="Sonido activo"
            name="enabled"
            checked={enabled}
            onChange={(event) => setEnabled(event.currentTarget.checked)}
          />
        </label>
        <div className={styles.formFooter}>
          {rule ? (
            <button
              type="button"
              className={styles.remove}
              onClick={() => {
                if (
                  window.confirm(
                    `¿Quitar el sonido de ${gift.name}? El MP3 seguirá en Mis audios.`,
                  )
                )
                  void run('delete');
              }}
            >
              Quitar sonido
            </button>
          ) : (
            <span className={styles.footerHint}>Puedes cambiarlo cuando quieras.</span>
          )}
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={!assets.length || !audience.valid}
          >
            {busy ? 'Procesando…' : rule ? 'Guardar cambios' : 'Asignar sonido'}
            <GiftSoundIcon name="arrow" />
          </button>
        </div>
      </fieldset>
    </form>
  );
}
