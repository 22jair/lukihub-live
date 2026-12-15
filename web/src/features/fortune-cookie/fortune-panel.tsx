'use client';

import { useEffect, useRef, useState } from 'react';
import {
  categories,
  defaultFortuneSettings,
  fortuneCardBackground,
  parseFortuneGift,
} from '../../../public/overlays/fortune-cookie/model.mjs';
import type {
  CategoryId,
  FortuneSettings,
  FortuneGift,
} from '../../../public/overlays/fortune-cookie/model.mjs';
import { FortuneQueue } from '../../../public/overlays/fortune-cookie/queue.mjs';
import type { FortunePhrase } from '../../../public/overlays/fortune-cookie/phrases.mjs';
import '../../../public/overlays/fortune-cookie/style.css';
import studio from '../studio/studio.module.css';
import styles from './fortune-panel.module.css';

import { OverlaySource } from '../studio/overlay-source';

export interface FortunePanelProps {
  initialSettings?: FortuneSettings;
  sourceUrl?: string;
}

const SNOWFLAKE_COUNT = 12;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function FortunePanel({
  initialSettings = defaultFortuneSettings,
  sourceUrl,
}: FortunePanelProps = {}) {
  const [selected, setSelected] = useState<CategoryId[]>(() => [
    ...initialSettings.categories,
  ]);
  const [background, setBackground] = useState(initialSettings.background);
  const opaqueBackground = useRef(
    initialSettings.background === 'transparent' ? 'theme' : initialSettings.background,
  );
  const [gift, setGift] = useState(initialSettings.gift);
  const [gifts, setGifts] = useState<FortuneGift[]>([]);
  const [loadingGifts, setLoadingGifts] = useState(false);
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
  const locked = opening || saving || loadingGifts;
  const themeRef = useRef(theme);

  useEffect(
    () => () => {
      request.current?.abort();
      request.current = null;
    },
    [],
  );

  useEffect(() => {
    const local = new FortuneQueue({ timers: { setTimeout, clearTimeout } });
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

  async function loadGifts() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoadingGifts(true);
    setNotice('');
    try {
      const response = await fetch('/api/fortune-cookie/gifts', {
        cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data?.error || 'No se pudieron cargar los regalos.');
      if (!controller.signal.aborted) {
        const catalog: FortuneGift[] = (data.gifts ?? [])
          .map((value: unknown) => parseFortuneGift(value))
          .filter((value: FortuneGift | null): value is FortuneGift => value !== null);
        setGifts(catalog);
        setGift((current) => catalog.find((item) => item.id === current?.id) ?? current);
      }
    } catch (error) {
      if (!controller.signal.aborted)
        setNotice(
          error instanceof Error ? error.message : 'No se pudieron cargar los regalos.',
        );
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoadingGifts(false);
      }
    }
  }

  function changeTheme(nextTheme: typeof theme) {
    setSnowing(false);
    setTheme(nextTheme);
  }

  return (
    <div className={styles.workspace}>
      <section
        ref={preview}
        className={`${styles.preview} fortune-card`}
        style={{ background: fortuneCardBackground(background) }}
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
                aria-valuemax={20}
              >
                <span key={result?.phrase.id} />
              </div>
            )}
          </article>
        </div>
        <p className={styles.previewStatus} role="status">
          {opening
            ? 'Abriendo la galleta…'
            : phase === 'revealed'
              ? `Predicción visible durante 20 segundos. En espera: ${pendingTurns}.`
              : 'Simula un regalo para descubrir tu predicción.'}
        </p>
      </section>
      <section className={studio.card} aria-labelledby="fortune-preferences">
        <h2 id="fortune-preferences">
          {sourceUrl ? 'Configura tu galleta' : 'Configura tu prueba'}
        </h2>
        {sourceUrl && (
          <>
            <OverlaySource
              url={sourceUrl}
              openLabel="Abrir fuente de prueba"
              privateLink
            />
            <p>
              Configura el enlace en 360 × 400 en OBS o LIVE Studio. Aumentar esos valores
              ahora solo añade espacio alrededor: la galleta conserva su tamaño. Para
              ganar nitidez al ampliarla, la fuente deberá adaptarse primero a 720 × 800.
            </p>
            <p>
              Al abrirse muestra la galleta cerrada con el estilo y fondo guardados.
              Después de guardar cambios, recárgala en OBS o LIVE Studio.
            </p>
          </>
        )}
        {sourceUrl && (
          <fieldset className={styles.background} disabled={saving || loadingGifts}>
            <legend>Regalo de TikTok que abre la galleta</legend>
            <label>
              Regalo
              <select
                value={gift?.id ?? ''}
                onChange={(event) =>
                  setGift(gifts.find((item) => item.id === event.target.value) ?? null)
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
            <button type="button" className="secondary-link" onClick={loadGifts}>
              {loadingGifts ? 'Cargando regalos…' : 'Cargar regalos del LIVE'}
            </button>
            <p>
              Conecta tu LIVE desde{' '}
              <a href="/panel/configuracion/conexiones">Conexiones</a>, carga los regalos
              y elige la donita real. Cada unidad tiene su turno de 20 segundos.
            </p>
          </fieldset>
        )}
        <p>Elige el estilo de tu galleta y las sorpresas que quieres revelar.</p>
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
        <fieldset className={styles.background} disabled={locked}>
          <legend>Fondo de la galleta</legend>
          <label>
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
            Transparente para OBS
          </label>
          <label>
            Color base del fondo
            <input
              id="fortune-background-color"
              type="color"
              value={color}
              disabled={background === 'transparent'}
              onChange={(event) => setBackground(event.target.value)}
            />
          </label>
        </fieldset>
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
            placeholder="Por ejemplo, Pepito"
          />
        </label>
        <label className={styles.name}>
          Cantidad para la prueba
          <input
            type="number"
            min={1}
            max={10000}
            value={quantity}
            onChange={(event) => setQuantity(Number(event.target.value))}
          />
        </label>
        <div className={styles.sampleGift}>
          <span aria-hidden="true">🍩</span>
          <div>
            <strong>{gift?.name ?? 'Donita · 30 puntos'}</strong>
            <span>Regalo de ejemplo para esta prueba</span>
          </div>
        </div>
        <div className={studio.actions}>
          {sourceUrl && (
            <button
              className="primary-link"
              type="button"
              disabled={locked || selected.length === 0}
              onClick={save}
            >
              {saving ? 'Guardando…' : 'Guardar configuración'}
            </button>
          )}
          <button
            className="primary-link"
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
            className="secondary-link"
            type="button"
            disabled={phase === 'idle'}
            onClick={reset}
          >
            Reiniciar vista
          </button>
        </div>
        {notice && <p role="status">{notice}</p>}
        <p className={styles.localNote}>
          {sourceUrl
            ? 'Simular prueba la cola solo en esta página. Los regalos reales del LIVE activan tu fuente de OBS.'
            : 'Los cambios se aplican a esta prueba y se reinician al recargar la página.'}
        </p>
      </section>
    </div>
  );
}
