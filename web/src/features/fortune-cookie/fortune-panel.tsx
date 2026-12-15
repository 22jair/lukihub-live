'use client';

import { useEffect, useRef, useState } from 'react';
import {
  categories,
  defaultFortuneSettings,
  fortuneCardBackground,
} from '../../../public/overlays/fortune-cookie/model.mjs';
import type {
  CategoryId,
  FortuneSettings,
  FortuneGift,
} from '../../../public/overlays/fortune-cookie/model.mjs';
import { FortuneQueue } from '../../../public/overlays/fortune-cookie/queue.mjs';
import type { FortunePhrase } from '../../../public/overlays/fortune-cookie/phrases.mjs';
import '../../../public/overlays/fortune-cookie/style.css';

import styles from './fortune-panel.module.css';

import { OverlaySource } from '../studio/overlay-source';

export interface FortunePanelProps {
  initialSettings?: FortuneSettings;
  sourceUrl?: string;
  gifts?: FortuneGift[];
}

const SNOWFLAKE_COUNT = 12;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function FortunePanel({
  initialSettings = defaultFortuneSettings,
  sourceUrl,
  gifts = [],
}: FortunePanelProps = {}) {
  const [selected, setSelected] = useState<CategoryId[]>(() => [
    ...initialSettings.categories,
  ]);
  const [background, setBackground] = useState(initialSettings.background);
  const opaqueBackground = useRef(
    initialSettings.background === 'transparent' ? 'theme' : initialSettings.background,
  );
  const [gift, setGift] = useState(
    () => gifts.find(({ id }) => id === initialSettings.gift?.id) ?? initialSettings.gift,
  );
  const [quantity, setQuantity] = useState(1);
  const [pendingTurns, setPendingTurns] = useState(0);
  const [name, setName] = useState('Pepito');
  const [theme, setTheme] = useState<'classic' | 'christmas'>(initialSettings.theme);
  const [snowing, setSnowing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'opening' | 'revealed'>('idle');
  const [result, setResult] = useState<{ user: string; phrase: FortunePhrase } | null>(
    null,
  );
  const queue = useRef<FortuneQueue | null>(null);
  const preview = useRef<HTMLElement>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  const opening = phase === 'opening';
  const isChristmas = theme === 'christmas';
  const defaultColor = isChristmas ? '#2d5140' : '#463929';
  const color = background.startsWith('#') ? background : defaultColor;
  const locked = opening || saving;
  const themeRef = useRef(theme);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  useEffect(() => {
    const local = new FortuneQueue({ timers: window });
    queue.current = local;
    let lastId: string | undefined;
    const unsubscribe = local.subscribe((state) => {
      setPhase(state.active?.phase ?? 'idle');
      setResult(
        state.active ? { user: state.active.user, phrase: state.active.phrase } : null,
      );
      setPendingTurns(state.pending);
      if (state.active?.id !== lastId) {
        lastId = state.active?.id;
        setSnowing(
          Boolean(
            state.active &&
            state.active.phase === 'opening' &&
            themeRef.current === 'christmas' &&
            !window.matchMedia(REDUCED_MOTION_QUERY).matches,
          ),
        );
      }
    });
    const release = local.retain();
    return () => {
      unsubscribe();
      release();
      local.clear();
      queue.current = null;
    };
  }, []);

  useEffect(() => {
    if (!selected.length) return;
    themeRef.current = theme;
    queue.current?.configure({ theme, categories: selected, background, gift });
  }, [theme, selected, background, gift]);

  useEffect(() => {
    if (opening)
      preview.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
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

  async function save() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setNotice('');
    try {
      const response = await fetch('/api/fortune-cookie', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ theme, categories: selected, background, gift }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error || 'No se pudo guardar.');
      if (!controller.signal.aborted)
        setNotice('Configuración guardada. Recarga la fuente de OBS para aplicarla.');
    } catch (error) {
      if (!controller.signal.aborted)
        setNotice(error instanceof Error ? error.message : 'No se pudo guardar.');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setSaving(false);
      }
    }
  }

  function simulate() {
    if (
      saving ||
      !selected.length ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 10000
    )
      return;
    queue.current?.simulate(name, quantity);
  }

  function reset() {
    queue.current?.clear();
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
        className={styles.previewColumn}
        aria-label="Vista de prueba de la galleta"
      >
        <div className={styles.previewShell}>
          <div className={styles.previewHeading}>
            <div>
              <span className={styles.eyebrow}>VISTA PREVIA</span>
              <h2>Así se verá en tu LIVE</h2>
            </div>
            <span className={styles.previewBadge}>Interactiva</span>
          </div>
          <div className={styles.stage} data-transparent={background === 'transparent'}>
            <div
              className={`${styles.cookieFrame} fortune-card`}
              style={{ background: fortuneCardBackground(background) }}
              data-theme={theme}
              data-transparent={background === 'transparent'}
            >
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
                            i === SNOWFLAKE_COUNT - 1
                              ? () => setSnowing(false)
                              : undefined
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
                  <h2>Galleta de la suerte</h2>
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
                      <h2 className="fortune-recipient">{result?.user}</h2>
                    </div>
                  </div>
                  <p className="fortune-message">{result?.phrase.text}</p>
                  {phase === 'revealed' && (
                    <div
                      className="fortune-timer"
                      role="progressbar"
                      aria-label="Tiempo de la predicción"
                      aria-valuemin={0}
                      aria-valuemax={15}
                    >
                      <p className="fortune-timer-label">
                        {pendingTurns > 0
                          ? 'Siguiente galleta'
                          : 'Volviendo a la galleta'}
                      </p>
                      <div className="fortune-timer-track">
                        <span key={result?.phrase.id} />
                      </div>
                    </div>
                  )}
                </article>
              </div>
            </div>
          </div>
          <p
            className={styles.previewStatus}
            role="status"
            data-active={phase !== 'idle'}
          >
            <span aria-hidden="true" />
            {opening
              ? 'Abriendo la galleta…'
              : phase === 'revealed'
                ? `Predicción visible durante 15 segundos. En espera: ${pendingTurns}.`
                : 'Tu galleta está lista. Prueba un regalo para abrirla.'}
          </p>
        </div>
        <section className={styles.testCard} aria-labelledby="fortune-test">
          <div className={styles.sectionHeading}>
            <span className={styles.sectionIcon} aria-hidden="true">
              ▷
            </span>
            <div>
              <h2 id="fortune-test">Prueba tu galleta</h2>
              <p>Simula un regalo y descubre una predicción.</p>
            </div>
          </div>
          <div className={styles.testInputs}>
            <label className={styles.field}>
              Nombre del participante
              <input
                value={name}
                maxLength={32}
                onChange={(event) => setName(event.target.value)}
                placeholder="Por ejemplo, Pepito"
              />
            </label>
            <label className={styles.field}>
              Cantidad para la prueba
              <input
                type="number"
                min={1}
                max={10000}
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
              />
            </label>
          </div>
          <div className={styles.testActions}>
            <button
              className={styles.primaryAction}
              type="button"
              disabled={
                saving ||
                selected.length === 0 ||
                !Number.isInteger(quantity) ||
                quantity < 1 ||
                quantity > 10000
              }
              onClick={simulate}
            >
              Simular donita de 30 puntos
            </button>
            <button
              className={styles.resetAction}
              type="button"
              disabled={phase === 'idle'}
              onClick={reset}
            >
              Reiniciar vista
            </button>
          </div>
          <p className={styles.testNote}>
            <span aria-hidden="true">🍩</span> Donita · 30 puntos{' '}
            <span>Solo una prueba local; no se envía a tu directo.</span>
          </p>
        </section>
      </section>
      <div className={styles.settingsColumn}>
        <section className={styles.settingsCard} aria-labelledby="fortune-preferences">
          <div className={styles.cardHeading}>
            <span className={styles.eyebrow}>A TU ESTILO</span>
            <h2 id="fortune-preferences">
              {sourceUrl ? 'Configura tu galleta' : 'Configura tu prueba'}
            </h2>
            <p>Personaliza la apariencia y elige qué sorpresas compartir.</p>
          </div>
          <div className={styles.settingsBody}>
            <fieldset className={styles.themes} disabled={locked}>
              <legend>Estilo de la galleta</legend>
              <label className={styles.themeChoice}>
                <input
                  type="radio"
                  name="fortune-theme"
                  value="classic"
                  checked={theme === 'classic'}
                  onChange={() => changeTheme('classic')}
                />
                <span className={styles.themeArt} data-theme="classic">
                  <img
                    src="/overlays/fortune-cookie/cookie-classic.webp"
                    width={640}
                    height={427}
                    alt=""
                    decoding="async"
                  />
                </span>
                <span className={styles.themeName}>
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
                <span className={styles.themeArt} data-theme="christmas">
                  <img
                    src="/overlays/fortune-cookie/cookie-christmas.webp"
                    width={640}
                    height={427}
                    alt=""
                    decoding="async"
                  />
                </span>
                <span className={styles.themeName}>
                  <strong>Navideño</strong>
                  <small>Lazo, esferas y nieve</small>
                </span>
              </label>
            </fieldset>
            <fieldset className={styles.background} disabled={locked}>
              <legend>Fondo de la galleta</legend>
              <div className={styles.backgroundControls}>
                <label className={styles.colorControl}>
                  <input
                    id="fortune-background-color"
                    type="color"
                    value={color}
                    disabled={background === 'transparent'}
                    onChange={(event) => setBackground(event.target.value)}
                  />
                  <span>
                    Color base del fondo<small>{color.toUpperCase()}</small>
                  </span>
                </label>
                <label className={styles.transparentControl}>
                  <input
                    id="fortune-transparent"
                    type="checkbox"
                    checked={background === 'transparent'}
                    onChange={(event) => {
                      if (event.target.checked) {
                        opaqueBackground.current = background;
                        setBackground('transparent');
                      } else {
                        setBackground(opaqueBackground.current);
                      }
                    }}
                  />
                  <span>Transparente para OBS</span>
                </label>
              </div>
            </fieldset>
            <div className={styles.divider} />
            <fieldset className={styles.categories} disabled={locked}>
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
              {selected.length * 30} predicciones habilitadas. Se mezclan sin repetir
              hasta agotar la selección.
            </p>
            {selected.length === 0 && (
              <p className={styles.error} role="alert">
                Selecciona al menos una categoría para probar.
              </p>
            )}
            {sourceUrl && (
              <>
                <div className={styles.divider} />
                <fieldset className={styles.giftField} disabled={saving}>
                  <legend>Regalo de TikTok que abre la galleta</legend>
                  <label className={styles.field}>
                    Regalo
                    <select
                      value={gift?.id ?? ''}
                      onChange={(event) =>
                        setGift(
                          gifts.find((item) => item.id === event.target.value) ?? null,
                        )
                      }
                    >
                      <option value="">Sin activar regalos</option>
                      {gift && !gifts.some((item) => item.id === gift.id) && (
                        <option value={gift.id}>{gift.name}</option>
                      )}
                      {gifts.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className={styles.helper}>
                    Cada unidad abre una galleta y muestra su predicción durante 15
                    segundos. <a href="/panel/regalos">Ver catálogo de regalos ↗</a>
                  </p>
                </fieldset>
              </>
            )}
          </div>
          <div className={styles.saveFooter}>
            {sourceUrl ? (
              <>
                <button
                  className={styles.primaryAction}
                  type="button"
                  disabled={locked || selected.length === 0}
                  onClick={save}
                >
                  {saving ? 'Guardando…' : 'Guardar configuración'}
                </button>
                <p>Después de guardar cambios, recárgala en OBS o LIVE Studio.</p>
              </>
            ) : (
              <p className={styles.localNote}>
                Los cambios se aplican a esta prueba y se reinician al recargar la página.
              </p>
            )}
            {notice && (
              <p className={styles.notice} role="status">
                {notice}
              </p>
            )}
          </div>
        </section>
        {sourceUrl && (
          <details className={styles.sourceCard}>
            <summary>
              <span className={styles.sectionIcon} aria-hidden="true">
                ↗
              </span>
              <span>
                <strong>Usar en OBS o LIVE Studio</strong>
                <small>Tu enlace privado de transmisión</small>
              </span>
              <span className={styles.disclosureArrow} aria-hidden="true">
                ⌄
              </span>
            </summary>
            <div className={styles.sourceBody}>
              <OverlaySource
                url={sourceUrl}
                openLabel="Abrir fuente de prueba"
                privateLink
              />
              <p className={styles.helper}>
                Configura el navegador en <strong>360 × 400</strong>. La fuente se abre
                con la galleta cerrada y tus ajustes guardados.{' '}
                <a href="/panel/configuracion/conexiones">Conectar mi LIVE ↗</a>
              </p>
              <p className={styles.helper}>
                Aumentar el tamaño del navegador solo añade espacio alrededor; para más
                nitidez al ampliarla, la escena debe adaptarse primero a 720 × 800.
              </p>
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
