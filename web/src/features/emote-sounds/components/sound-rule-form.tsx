import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  DEFAULT_SOUND_AUDIENCE,
  MAX_FAN_LEVEL,
  SOUND_AUDIENCE_GROUPS,
  soundAudienceFromGroups,
  soundAudienceGroups,
} from '../model';
import type { AudioAsset, DetectedEmote, SoundAudienceGroup, SoundRule } from '../model';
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
  const [isPublic, setIsPublic] = useState(rule?.audience === 'public');
  const [groups, setGroups] = useState<readonly SoundAudienceGroup[]>(() =>
    soundAudienceGroups(
      isPublic ? DEFAULT_SOUND_AUDIENCE : (rule?.audience ?? DEFAULT_SOUND_AUDIENCE),
    ),
  );
  const [minimumFanLevel, setMinimumFanLevel] = useState(
    String(rule?.minimumFanLevel ?? 1),
  );
  const isDemo = emote.id === 'demo';
  const audience = isPublic ? 'public' : soundAudienceFromGroups(groups);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isDemo && !audience) return;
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
        <p className={styles.hint}>La fuente reproduce hasta 8 segundos por clip.</p>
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
          <fieldset className={styles.audience}>
            <legend>Quién puede activar el sonido</legend>
            <input type="hidden" name="audience" value={audience ?? ''} />
            <div className={styles.audienceChoices}>
              {(Object.keys(SOUND_AUDIENCE_GROUPS) as SoundAudienceGroup[]).map(
                (group) => (
                  <label key={group} className={styles.toggle}>
                    <input
                      type="checkbox"
                      checked={!isPublic && groups.includes(group)}
                      disabled={isPublic}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setGroups((current) =>
                          checked
                            ? [...current, group]
                            : current.filter((item) => item !== group),
                        );
                      }}
                    />
                    {SOUND_AUDIENCE_GROUPS[group]}
                  </label>
                ),
              )}
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(event) => setIsPublic(event.currentTarget.checked)}
                />
                Público
              </label>
            </div>
            <p className={styles.audienceHint} aria-live="polite">
              {isPublic
                ? 'Cualquier espectador puede activar este sonido.'
                : audience
                  ? 'Basta con cumplir una de las opciones marcadas.'
                  : 'Marca al menos una audiencia o elige Público.'}
            </p>
            {!isPublic && groups.includes('fan_club') && (
              <label className={styles.audienceLevel}>
                Nivel mínimo de Quiéreme
                <input
                  type="number"
                  name="minimumFanLevel"
                  min="1"
                  max={MAX_FAN_LEVEL}
                  value={minimumFanLevel}
                  onChange={(event) => setMinimumFanLevel(event.currentTarget.value)}
                  required
                />
              </label>
            )}
          </fieldset>
        )}
        <label className={styles.toggle}>
          <input type="checkbox" name="enabled" defaultChecked={rule?.enabled ?? true} />
          Regla activa
        </label>
        <div className={styles.actions}>
          <button
            className="primary-link"
            disabled={!assets.length || (!isDemo && !audience)}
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
