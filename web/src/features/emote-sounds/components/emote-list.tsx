import { useEffect, useRef } from 'react';
import { soundAudienceLabel } from '../model';
import type { DetectedEmote, SoundRule } from '../model';
import styles from './emote-sounds.module.css';

interface EmoteListProps {
  emotes: ReadonlyMap<string, DetectedEmote>;
  rules: ReadonlyMap<string, SoundRule>;
  selectedKey: string;
  checked: ReadonlySet<string>;
  disabled: boolean;
  onSelect: (key: string) => void;
  onCheck: (key: string, checked: boolean) => void;
  onCheckAll: (checked: boolean) => void;
}

function stickerName(emote: DetectedEmote) {
  if (emote.id === 'demo') return 'Sticker de prueba';
  return emote.username ? '@' + emote.username : 'Sticker';
}

export function StickerIdentity({ emote }: { emote: DetectedEmote }) {
  const demo = emote.id === 'demo';
  return (
    <span className={styles.stickerIdentity}>
      {emote.image ? (
        <img
          src={emote.image}
          referrerPolicy="no-referrer"
          alt=""
          width={28}
          height={28}
          loading="lazy"
        />
      ) : (
        <span aria-hidden="true" className={styles.thumbnail}>
          {demo ? '✦' : '?'}
        </span>
      )}
      <span className={styles.emoteLabel}>
        {stickerName(emote)}
        {!demo && <small>{emote.id}</small>}
      </span>
    </span>
  );
}

export function EmoteList({
  emotes,
  rules,
  selectedKey,
  checked,
  disabled,
  onSelect,
  onCheck,
  onCheckAll,
}: EmoteListProps) {
  const selectAll = useRef<HTMLInputElement>(null);
  const count = emotes.size - 1;
  const allChecked = count > 0 && checked.size === count;
  const partlyChecked = checked.size > 0 && !allChecked;

  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = partlyChecked;
  }, [partlyChecked]);

  return (
    <div className={styles.emotes}>
      <table aria-label="Mis stickers">
        <thead>
          <tr>
            <th scope="col" className={styles.checkCell}>
              <input
                ref={selectAll}
                type="checkbox"
                aria-label="Seleccionar todos los stickers para quitar"
                checked={allChecked}
                disabled={disabled || count === 0}
                onChange={(event) => onCheckAll(event.currentTarget.checked)}
              />
            </th>
            <th scope="col">Sticker</th>
            <th scope="col">Sonido</th>
          </tr>
        </thead>
        <tbody>
          {[...emotes].map(([key, item]) => {
            const demo = item.id === 'demo';
            const name = stickerName(item);
            const label = demo ? name : `${name} · ${item.id}`;
            const rule = rules.get(key);
            const status = rule?.enabled ? 'Activo' : 'En pausa';
            return (
              <tr key={key} data-selected={selectedKey === key}>
                <td className={styles.checkCell}>
                  {!demo && (
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${label} para quitar`}
                      checked={checked.has(key)}
                      disabled={disabled}
                      onChange={(event) => onCheck(key, event.currentTarget.checked)}
                    />
                  )}
                </td>
                <td>
                  <button
                    className={styles.emoteName}
                    type="button"
                    aria-pressed={selectedKey === key}
                    title={label}
                    disabled={disabled}
                    onClick={() => onSelect(key)}
                  >
                    <StickerIdentity emote={item} />
                  </button>
                </td>
                <td>
                  <button
                    className={styles.emoteSound}
                    type="button"
                    aria-label={
                      rule
                        ? `Editar ${rule.fileName} (${status}) de ${label}`
                        : `Asignar audio a ${label}`
                    }
                    aria-pressed={selectedKey === key}
                    title={rule?.fileName}
                    disabled={disabled}
                    onClick={() => onSelect(key)}
                  >
                    {rule ? (
                      <>
                        <span className={styles.audioName}>{rule.fileName}</span>
                        <small className={styles.emoteStatus}>
                          {status} · {demo ? 'Prueba manual' : soundAudienceLabel(rule)}
                        </small>
                      </>
                    ) : (
                      'Asignar audio'
                    )}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
