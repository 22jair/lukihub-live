import Link from 'next/link';
import type { Overlay } from '../overlays';

export function OverlayCard({ overlay }: { overlay: Overlay }) {
  return (
    <article className="overlay-card" aria-labelledby={`title-${overlay.id}`}>
      <div className="card-info">
        <div className="card-heading">
          <span className="eyebrow">{overlay.category}</span>
        </div>
        <h3 id={`title-${overlay.id}`}>{overlay.name}</h3>
        <p>{overlay.description}</p>
        <ul className="tags">
          {overlay.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
        <div className="card-actions">
          <Link className="primary-link" href={overlay.studioPath} prefetch={false}>
            Configurar
          </Link>
          <a className="secondary-link" href={overlay.panel}>
            Probar efectos
          </a>
        </div>
      </div>
    </article>
  );
}
