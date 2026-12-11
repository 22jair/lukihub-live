'use client';

import { useEffect, useRef, useState } from 'react';
import { categories } from '../../../public/overlays/fortune-cookie/model.mjs';
import type { CategoryId } from '../../../public/overlays/fortune-cookie/model.mjs';
import { createPhraseBag } from '../../../public/overlays/fortune-cookie/phrase-bag.mjs';
import type { FortunePhrase } from '../../../public/overlays/fortune-cookie/phrases.mjs';
import '../../../public/overlays/fortune-cookie/style.css';
import studio from '../studio/studio.module.css';
import styles from './fortune-panel.module.css';

const SNOWFLAKE_COUNT = 12;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function FortunePanel() {
  const [selected, setSelected] = useState<CategoryId[]>(() =>
    categories.map(({ id }) => id),
  );
  const [name, setName] = useState('María');
  const [theme, setTheme] = useState<'classic' | 'christmas'>('classic');
  const [snowing, setSnowing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'opening' | 'revealed'>('idle');
  const [result, setResult] = useState<{ user: string; phrase: FortunePhrase } | null>(
    null,
  );
  const bag = useRef<ReturnType<typeof createPhraseBag> | null>(null);
  const preview = useRef<HTMLElement>(null);
  const opening = phase === 'opening';
  const isChristmas = theme === 'christmas';

  useEffect(() => {
    if (!opening) return;
    preview.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    const timer = setTimeout(() => setPhase('revealed'), 1300);
    return () => clearTimeout(timer);
  }, [opening]);

  useEffect(() => {
    if (!snowing) return;
    const preference = window.matchMedia(REDUCED_MOTION_QUERY);
    const stopIfReduced = () => {
      if (preference.matches) setSnowing(false);
    };
    stopIfReduced();
    preference.addEventListener('change', stopIfReduced);
    return () => preference.removeEventListener('change', stopIfReduced);
  }, [snowing]);

  function simulate() {
    if (opening) return;
    if (!bag.current) bag.current = createPhraseBag();
    const phrase = bag.current.next(selected);
    if (!phrase) return;
    setResult({ user: name.trim() || 'Participante', phrase });
    setSnowing(isChristmas && !window.matchMedia(REDUCED_MOTION_QUERY).matches);
    setPhase('opening');
  }

  function reset() {
    setPhase('idle');
    setResult(null);
    setSnowing(false);
  }

  function changeTheme(nextTheme: typeof theme) {
    setSnowing(false);
    setTheme(nextTheme);
  }

  return (
    <div className={styles.workspace}>
      <section
        ref={preview}
        className={styles.preview}
        data-theme={theme}
        aria-label="Vista de prueba de la galleta"
      >
        <div className={styles.previewHeading}>
          <span>VISTA PREVIA</span>
          <span className={styles.previewSize}>360 × 400</span>
        </div>
        <div className="fortune-scene" data-phase={phase} data-theme={theme}>
          {isChristmas && (
            <div className="fortune-christmas-decor" aria-hidden="true">
              <img
                className="fortune-christmas-trim"
                src="/overlays/fortune-cookie/christmas-trim.svg"
                width={360}
                height={400}
                alt=""
                decoding="async"
              />
              {snowing &&
                Array.from({ length: SNOWFLAKE_COUNT }, (_, i) => (
                  <span
                    key={`${result?.phrase.id ?? 'idle'}-${i}`}
                    className="fortune-snowflake"
                    onAnimationEnd={
                      i === SNOWFLAKE_COUNT - 1 ? () => setSnowing(false) : undefined
                    }
                    style={{
                      left: `${4 + i * 8}%`,
                      animationDelay: `${i * 40}ms`,
                      fontSize: `${2 + (i % 3)}cqw`,
                    }}
                  >
                    ❄
                  </span>
                ))}
            </div>
          )}
          <header className="fortune-heading">
            <span aria-hidden="true">{isChristmas ? '❄' : '✧'}</span>
            <p>{isChristmas ? 'UNA SORPRESA DE NAVIDAD' : 'UN PEDACITO DE DESTINO'}</p>
          </header>
          <div className="fortune-cookie" aria-hidden="true">
            <div className="fortune-slip" />
            {(['left', 'right'] as const).map((side) => (
              <div key={side} className={`fortune-half fortune-${side}`}>
                <img
                  src={`/overlays/fortune-cookie/cookie-${theme}.webp`}
                  width={640}
                  height={427}
                  alt=""
                  decoding="async"
                  draggable={false}
                />
              </div>
            ))}
          </div>
          <article
            className="fortune-paper"
            hidden={phase !== 'revealed'}
            aria-live="polite"
          >
            <p className="fortune-category">
              {categories.find(({ id }) => id === result?.phrase.category)?.label}
            </p>
            <div className="fortune-person">
              <span className="fortune-avatar" aria-hidden="true">
                {avatarFailed ? (
                  result?.user.slice(0, 1).toLocaleUpperCase()
                ) : (
                  <img
                    src="/images/default-avatar.webp"
                    width={36}
                    height={36}
                    alt=""
                    decoding="async"
                    onError={() => setAvatarFailed(true)}
                  />
                )}
              </span>
              <div className="fortune-person-name">
                <p className="fortune-for">Una predicción para</p>
                <h2 className="fortune-recipient">{result?.user}</h2>
              </div>
            </div>
            <p className="fortune-message">{result?.phrase.text}</p>
            <div className="fortune-signature">
              <span aria-hidden="true">{isChristmas ? '❄' : '✧'}</span>
              <span>
                {isChristmas ? 'La magia está por llegar' : 'Lo mejor está por venir'}
              </span>
            </div>
          </article>
          <footer className="fortune-footer">
            <p>
              {phase === 'idle'
                ? 'Tu próxima sorpresa está por abrirse'
                : 'Una galletita, una nueva posibilidad'}
            </p>
            <span>
              {isChristmas ? 'GALLETITA · EDICIÓN NAVIDAD' : 'GALLETITA DE LA SUERTE'}
            </span>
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
        <p>Elige el estilo de tu galleta y las sorpresas que quieres revelar.</p>
        <fieldset className={styles.themes} disabled={opening}>
          <legend>Estilo de la galleta</legend>
          <label className={styles.themeChoice}>
            <input
              type="radio"
              name="fortune-theme"
              value="classic"
              checked={theme === 'classic'}
              onChange={() => changeTheme('classic')}
            />
            <span className={styles.themeSwatch} data-theme="classic" aria-hidden="true">
              ✧
            </span>
            <span>
              <strong>Clásico</strong>
              <small>Dorado y vainilla</small>
            </span>
          </label>
          <label className={styles.themeChoice}>
            <input
              type="radio"
              name="fortune-theme"
              value="christmas"
              checked={theme === 'christmas'}
              onChange={() => changeTheme('christmas')}
            />
            <span
              className={styles.themeSwatch}
              data-theme="christmas"
              aria-hidden="true"
            >
              ❄
            </span>
            <span>
              <strong>Navideño</strong>
              <small>Lazo, esferas y nieve</small>
            </span>
          </label>
        </fieldset>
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
