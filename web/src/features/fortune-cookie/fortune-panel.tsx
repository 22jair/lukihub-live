'use client';

import { useEffect, useRef, useState } from 'react';
import { categories } from '../../../public/overlays/fortune-cookie/model.mjs';
import type { CategoryId } from '../../../public/overlays/fortune-cookie/model.mjs';
import { createPhraseBag } from '../../../public/overlays/fortune-cookie/phrase-bag.mjs';
import type { FortunePhrase } from '../../../public/overlays/fortune-cookie/phrases.mjs';
import '../../../public/overlays/fortune-cookie/style.css';
import studio from '../studio/studio.module.css';
import styles from './fortune-panel.module.css';

export function FortunePanel() {
  const [selected, setSelected] = useState<CategoryId[]>(() =>
    categories.map(({ id }) => id),
  );
  const [name, setName] = useState('María');
  const [phase, setPhase] = useState<'idle' | 'opening' | 'revealed'>('idle');
  const [result, setResult] = useState<{ user: string; phrase: FortunePhrase } | null>(
    null,
  );
  const bag = useRef<ReturnType<typeof createPhraseBag> | null>(null);
  const preview = useRef<HTMLElement>(null);
  const opening = phase === 'opening';

  useEffect(() => {
    if (!opening) return;
    const timer = setTimeout(() => setPhase('revealed'), 1300);
    return () => clearTimeout(timer);
  }, [opening]);

  function simulate() {
    if (opening) return;
    if (!bag.current) bag.current = createPhraseBag();
    const phrase = bag.current.next(selected);
    if (!phrase) return;
    setResult({ user: name.trim() || 'Participante', phrase });
    setPhase('opening');
    preview.current?.scrollIntoView({ block: 'center' });
  }

  function reset() {
    setPhase('idle');
    setResult(null);
  }

  return (
    <div className={styles.workspace}>
      <section
        ref={preview}
        className={styles.preview}
        aria-label="Vista de prueba de la galleta"
      >
        <div className={styles.previewHeading}>
          <span>VISTA PREVIA</span>
          <span>🥠</span>
        </div>
        <div className="fortune-scene" data-phase={phase}>
          <header className="fortune-heading">
            <span aria-hidden="true">✧</span>
            <p>UN PEDACITO DE DESTINO</p>
          </header>
          <div className="fortune-cookie" aria-hidden="true">
            <div className="fortune-half fortune-left" />
            <div className="fortune-half fortune-right" />
            <div className="fortune-fold" />
          </div>
          <article
            className="fortune-paper"
            hidden={phase !== 'revealed'}
            aria-live="polite"
          >
            <p className="fortune-category">
              {categories.find(({ id }) => id === result?.phrase.category)?.label}
            </p>
            <h2 className="fortune-recipient">{result?.user}</h2>
            <p className="fortune-message">{result?.phrase.text}</p>
            <span className="fortune-seal" aria-hidden="true">
              ✧
            </span>
          </article>
          <footer className="fortune-footer">
            <p>
              {phase === 'idle'
                ? 'Tu próxima sorpresa está por abrirse'
                : 'Una galletita, una nueva posibilidad'}
            </p>
            <span>GALLETITA DE LA SUERTE</span>
          </footer>
        </div>
        <p className={styles.previewStatus} role="status">
          {opening
            ? 'Abriendo la galleta…'
            : phase === 'revealed'
              ? 'Tu predicción está lista. Puedes simular otro regalo.'
              : 'Simula un regalo para descubrir tu predicción.'}
        </p>
      </section>
      <section className={studio.card} aria-labelledby="fortune-preferences">
        <h2 id="fortune-preferences">Configura tu prueba</h2>
        <p>Combina las categorías que quieras. Cada una contiene 30 predicciones.</p>
        <fieldset className={styles.categories} disabled={opening}>
          <legend>Categorías del juego</legend>
          {categories.map((category) => (
            <label key={category.id} className={styles.category}>
              <input
                type="checkbox"
                checked={selected.includes(category.id)}
                onChange={(event) => {
                  setSelected((current) =>
                    event.target.checked
                      ? [...current, category.id]
                      : current.filter((id) => id !== category.id),
                  );
                }}
              />
              <span aria-hidden="true">{category.icon}</span>
              {category.label}
              <small>30</small>
            </label>
          ))}
        </fieldset>
        <p>
          {selected.length * 30} predicciones habilitadas. Se mezclan sin repetir hasta
          agotar la selección.
        </p>
        {selected.length === 0 && (
          <p className={styles.error} role="alert">
            Selecciona al menos una categoría para probar.
          </p>
        )}
        <label className={styles.name}>
          Nombre del participante
          <input
            value={name}
            maxLength={32}
            onChange={(event) => setName(event.target.value)}
            placeholder="Por ejemplo, María"
          />
        </label>
        <div className={styles.sampleGift}>
          <span aria-hidden="true">🍩</span>
          <div>
            <strong>Donita · 30 puntos</strong>
            <span>Regalo de ejemplo para esta prueba</span>
          </div>
        </div>
        <div className={studio.actions}>
          <button
            className="primary-link"
            type="button"
            disabled={opening || selected.length === 0}
            onClick={simulate}
          >
            {opening ? 'Abriendo…' : 'Simular donita de 30 puntos'}
          </button>
          <button
            className="secondary-link"
            type="button"
            disabled={phase === 'idle'}
            onClick={reset}
          >
            Reiniciar vista
          </button>
        </div>
        <p className={styles.localNote}>
          Los cambios se aplican a esta prueba y se reinician al recargar la página.
        </p>
      </section>
    </div>
  );
}
