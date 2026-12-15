'use client';

import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  defaultGiftFilters,
  filterGifts,
  regionFlag,
  regionName,
  type Gift,
  type GiftFilters,
} from './model';
import styles from './gift-catalog.module.css';

const pageSize = 48;
const number = new Intl.NumberFormat('es-PE');

function GiftCard({ gift }: { gift: Gift }) {
  const [imageFailed, setImageFailed] = useState(false);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(gift.id);
      toast.success(`ID de ${gift.name} copiado`);
    } catch {
      toast.error('No se pudo copiar el ID', {
        description: `Puedes copiarlo manualmente: ${gift.id}`,
      });
    }
  }

  return (
    <li className={styles.card}>
      <div className={styles.cardMain}>
        <div className={styles.image}>
          {imageFailed ? (
            <span role="img" aria-label="Imagen no disponible">
              🎁
            </span>
          ) : (
            // The imported WebP files are served by LukiHub; no remote image requests.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={gift.image}
              alt=""
              width={76}
              height={76}
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
            />
          )}
        </div>
        <div className={styles.info}>
          <h2>{gift.name}</h2>
          <p className={styles.coins}>
            <span aria-hidden="true">●</span> {number.format(gift.coins)}{' '}
            <span>monedas</span>
          </p>
          <button
            type="button"
            className={styles.copy}
            onClick={copyId}
            aria-label={`Copiar ID ${gift.id} de ${gift.name}`}
            title="Copiar ID"
          >
            ID {gift.id} <span aria-hidden="true">⧉</span>
          </button>
        </div>
        <a
          className={styles.download}
          href={gift.image}
          download={`${gift.id}.webp`}
          aria-label={`Descargar imagen de ${gift.name}`}
          title="Descargar imagen"
        >
          <svg
            viewBox="0 0 24 24"
            width="19"
            height="19"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" />
          </svg>
        </a>
      </div>
      <div className={styles.availability}>
        {gift.global ? (
          <span className={styles.global}>◎ Global</span>
        ) : gift.regions.length ? (
          <details className={styles.regions}>
            <summary aria-label={`Ver países de ${gift.name}`}>
              <span aria-hidden="true">
                {gift.regions.slice(0, 3).map(regionFlag).join(' ')}
              </span>
              <span>
                {gift.regions.length === 1
                  ? regionName(gift.regions[0])
                  : `${gift.regions.length} países`}
              </span>
            </summary>
            <p>{gift.regions.map(regionName).join(', ')}</p>
          </details>
        ) : (
          <span>Sin región especificada</span>
        )}
      </div>
    </li>
  );
}

export function GiftCatalog({ gifts }: { gifts: Gift[] }) {
  const results = useRef<HTMLDivElement>(null);
  const [filters, setFilters] = useState(defaultGiftFilters);
  const [page, setPage] = useState(1);
  const regions = useMemo(
    () =>
      [...new Set(gifts.flatMap((gift) => gift.regions))].sort((a, b) =>
        regionName(a).localeCompare(regionName(b), 'es'),
      ),
    [gifts],
  );
  const filtered = useMemo(() => filterGifts(gifts, filters), [gifts, filters]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const start = (currentPage - 1) * pageSize;
  const visible = filtered.slice(start, start + pageSize);
  const hasFilters =
    filters.query ||
    filters.region ||
    filters.minCoins ||
    filters.maxCoins ||
    filters.sort !== 'coins-asc';
  const invalidRange =
    filters.minCoins !== '' &&
    filters.maxCoins !== '' &&
    Number(filters.minCoins) > Number(filters.maxCoins);

  function updateFilters(change: Partial<GiftFilters>) {
    setFilters((previous) => ({ ...previous, ...change }));
    setPage(1);
  }

  function reset() {
    setFilters(defaultGiftFilters);
    setPage(1);
  }

  function changePage(next: number) {
    setPage(next);
    results.current?.scrollIntoView({ block: 'start' });
  }

  return (
    <section aria-label="Catálogo de regalos" className={styles.catalog}>
      <div className={styles.filters}>
        <label>
          Buscar regalo
          <input
            type="search"
            value={filters.query}
            onChange={(event) => updateFilters({ query: event.target.value })}
            placeholder="Nombre o ID del regalo"
          />
        </label>
        <label>
          País
          <select
            value={filters.region}
            onChange={(event) => updateFilters({ region: event.target.value })}
          >
            <option value="">Todos los países</option>
            <option value="global">Solo regalos globales</option>
            {regions.map((region) => (
              <option key={region} value={region}>
                {regionName(region)} ({region})
              </option>
            ))}
          </select>
        </label>
        <fieldset className={styles.price}>
          <legend>Monedas</legend>
          <label>
            <span className={styles.srOnly}>Mínimo de monedas</span>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="Desde"
              value={filters.minCoins}
              onChange={(event) => updateFilters({ minCoins: event.target.value })}
              aria-invalid={invalidRange}
              aria-describedby={invalidRange ? 'gift-range-error' : undefined}
            />
          </label>
          <span aria-hidden="true">—</span>
          <label>
            <span className={styles.srOnly}>Máximo de monedas</span>
            <input
              type="number"
              min="0"
              step="1"
              placeholder="Hasta"
              value={filters.maxCoins}
              onChange={(event) => updateFilters({ maxCoins: event.target.value })}
              aria-invalid={invalidRange}
              aria-describedby={invalidRange ? 'gift-range-error' : undefined}
            />
          </label>
        </fieldset>
        <label>
          Ordenar por
          <select
            value={filters.sort}
            onChange={(event) =>
              updateFilters({ sort: event.target.value as GiftFilters['sort'] })
            }
          >
            <option value="coins-asc">Menor valor</option>
            <option value="coins-desc">Mayor valor</option>
            <option value="name">Nombre: A–Z</option>
          </select>
        </label>
      </div>
      {invalidRange ? (
        <p id="gift-range-error" className={styles.rangeError}>
          El mínimo de monedas debe ser menor o igual al máximo.
        </p>
      ) : null}
      <div className={styles.results} ref={results}>
        <p role="status">
          {number.format(filtered.length)} regalos{' '}
          {filtered.length !== gifts.length
            ? `de ${number.format(gifts.length)}`
            : 'en el catálogo'}
          {visible.length ? (
            <span>
              {' '}
              · Mostrando {number.format(start + 1)}–
              {number.format(start + visible.length)}
            </span>
          ) : null}
        </p>
        {hasFilters ? (
          <button type="button" onClick={reset}>
            Limpiar filtros
          </button>
        ) : null}
      </div>
      {visible.length ? (
        <ul className={styles.grid}>
          {visible.map((gift) => (
            <GiftCard key={gift.id} gift={gift} />
          ))}
        </ul>
      ) : (
        <div className={styles.empty}>
          <span aria-hidden="true">⌕</span>
          <h2>No encontramos regalos</h2>
          <p>Prueba otro nombre, ID, país o rango de monedas.</p>
          <button type="button" className="secondary-link" onClick={reset}>
            Ver todos los regalos
          </button>
        </div>
      )}
      {pages > 1 ? (
        <nav aria-label="Páginas del catálogo" className={styles.pagination}>
          <button
            type="button"
            disabled={currentPage === 1}
            onClick={() => changePage(currentPage - 1)}
          >
            ← Anterior
          </button>
          <span>
            Página {currentPage} de {pages}
          </span>
          <button
            type="button"
            disabled={currentPage === pages}
            onClick={() => changePage(currentPage + 1)}
          >
            Siguiente →
          </button>
        </nav>
      ) : null}
      <p className={styles.note}>
        La disponibilidad y el valor pueden variar según la región y las actualizaciones
        de TikTok.
      </p>
    </section>
  );
}
