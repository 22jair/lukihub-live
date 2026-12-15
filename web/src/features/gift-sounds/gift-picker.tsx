import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultGiftFilters, filterGifts } from '../gifts/model';
import type { Gift } from '../gifts/model';
import { GiftArtwork } from './gift-artwork';
import { GiftSoundIcon } from './gift-sound-icon';
import styles from './gift-sounds.module.css';

export function GiftPicker({
  gifts,
  configuredIds,
  onSelect,
  onClose,
}: {
  gifts: Gift[];
  configuredIds: Set<string>;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [limit, setLimit] = useState(24);
  const filtered = useMemo(
    () =>
      filterGifts(gifts, { ...defaultGiftFilters, query }).filter(
        (gift) => filter === 'all' || !configuredIds.has(gift.id),
      ),
    [gifts, query, filter, configuredIds],
  );

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;
    element?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={styles.picker}
      aria-labelledby="gift-picker-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const bounds = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < bounds.left ||
          event.clientX > bounds.right ||
          event.clientY < bounds.top ||
          event.clientY > bounds.bottom
        )
          onClose();
      }}
    >
      <div className={styles.pickerHead}>
        <div>
          <span className={styles.eyebrow}>CATÁLOGO DE TIKTOK</span>
          <h2 id="gift-picker-title">Elige un regalo</h2>
          <p>Después podrás asignarle un sonido de tu biblioteca.</p>
        </div>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Cerrar selector de regalos"
          onClick={onClose}
        >
          <GiftSoundIcon name="close" />
        </button>
      </div>
      <div className={styles.pickerTools}>
        <label className={styles.search}>
          <GiftSoundIcon name="search" />
          <input
            autoFocus
            type="search"
            value={query}
            placeholder="Buscar por nombre o ID…"
            aria-label="Buscar regalo por nombre o ID"
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(24);
            }}
          />
        </label>
        <div className={styles.filters} role="group" aria-label="Filtrar regalos">
          <button
            type="button"
            aria-pressed={filter === 'all'}
            onClick={() => {
              setFilter('all');
              setLimit(24);
            }}
          >
            Todos
          </button>
          <button
            type="button"
            aria-pressed={filter === 'available'}
            onClick={() => {
              setFilter('available');
              setLimit(24);
            }}
          >
            Sin configurar
          </button>
        </div>
      </div>
      <div className={styles.pickerBody}>
        {filtered.length ? (
          <ul className={styles.pickerGrid}>
            {filtered.slice(0, limit).map((gift) => (
              <li key={gift.id}>
                <button
                  type="button"
                  onClick={() => onSelect(gift.id)}
                  aria-label={`${configuredIds.has(gift.id) ? 'Editar sonido de' : 'Elegir'} ${gift.name}, ID ${gift.id}`}
                >
                  <GiftArtwork gift={gift} large />
                  <strong>{gift.name}</strong>
                  <span>
                    {gift.coins} {gift.coins === 1 ? 'moneda' : 'monedas'}
                  </span>
                  <span className={styles.giftId}>ID {gift.id}</span>
                  {configuredIds.has(gift.id) ? <small>Con sonido</small> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.noResults}>
            <GiftSoundIcon name="search" />
            <h3>No encontramos regalos</h3>
            <p>Prueba con otro nombre o ID.</p>
          </div>
        )}
      </div>
      <div className={styles.pickerFooter}>
        <span role="status">
          {Math.min(limit, filtered.length)} de {filtered.length} regalos
        </span>
        {filtered.length > limit ? (
          <button
            type="button"
            className={styles.textButton}
            onClick={() => setLimit((value) => value + 24)}
          >
            Ver más regalos <GiftSoundIcon name="arrow" />
          </button>
        ) : (
          <span>Selecciona uno para continuar</span>
        )}
      </div>
    </dialog>
  );
}
