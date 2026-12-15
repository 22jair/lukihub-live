import Link from 'next/link';
import { studioAudioLibrary } from '../../studio/routes';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { AudienceFields, useAudienceEditor } from '../../audience/audience-fields';
import type { AudioAsset, DetectedEmote, SoundRule } from '../model';
import { StickerIdentity } from './emote-list';
import styles from './emote-sounds.module.css';

interface SoundFormProps {
  assets: AudioAsset[];
  emote: DetectedEmote;
  rule?: SoundRule;
  ready: boolean;
  busy: boolean;
  run: (action: string, form?: FormData) => Promise<boolean>;
}

export function SoundForm({ assets, emote, rule, ready, busy, run }: SoundFormProps) {
  const [volume, setVolume] = useState(rule?.volume ?? 65);
  const audience = useAudienceEditor(rule);
  const isDemo = emote.id === 'demo';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isDemo && !audience.valid) return;
    void run('save', new FormData(event.currentTarget));
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>Sonido del sticker</legend>
        <div className={styles.formSticker}>
          <StickerIdentity emote={emote} />
        </div>
        <label>
          Audio de mi biblioteca
          <select name="path" required defaultValue={rule?.path ?? ''}>
            <option value="" disabled>
              {assets.length ? 'Selecciona un audio' : 'Sube primero un MP3 a Mis audios'}
            </option>
            {assets.map((asset) => (
              <option key={asset.path} value={asset.path}>
                {asset.fileName}
              </option>
            ))}
          </select>
        </label>
        <p className={styles.hint}>
          La fuente reproduce hasta 8 segundos por clip.{' '}
          <Link href={studioAudioLibrary}>Gestionar Mis audios</Link>.
        </p>
        <div className={styles.options}>
          <label>
            <span className={styles.volume}>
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
          <label>
            Espera entre sonidos (s)
            <input
              type="number"
              name="cooldown"
              min="0"
              max="30"
              defaultValue={rule?.cooldown ?? 3}
              required
            />
          </label>
        </div>
        {!isDemo && (
          <div className={styles.audience}>
            <AudienceFields
              editor={audience}
              legend="Quién puede activar el sonido"
              publicHint="Cualquier espectador puede activar este sonido."
            />
          </div>
        )}
        <label className={styles.toggle}>
          <input type="checkbox" name="enabled" defaultChecked={rule?.enabled ?? true} />
          Regla activa
        </label>
        <div className={styles.actions}>
          <button
            className="primary-link"
            disabled={!assets.length || (!isDemo && !audience.valid)}
            type="submit"
          >
            Guardar sonido
          </button>
          {rule && (
            <>
              <button
                className="secondary-link"
                type="button"
                onClick={() => void run('preview')}
              >
                Escuchar aquí
              </button>
              <button
                className="secondary-link"
                type="button"
                disabled={!ready}
                onClick={() => void run('test')}
              >
                Probar en la fuente
              </button>
              <button
                className={styles.remove}
                type="button"
                onClick={() => {
                  if (window.confirm('¿Eliminar el audio asignado a este emote?'))
                    void run('delete');
                }}
              >
                Eliminar regla
              </button>
            </>
          )}
        </div>
      </fieldset>
    </form>
  );
}
