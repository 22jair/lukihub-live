import Link from 'next/link';
import { OverlayResolutionGuide } from '../../../components/overlay-resolution-guide';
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
        <OverlayResolutionGuide size={overlay.size} />
        <div className="card-actions">
          {overlay.route === '/live' ? (
            <Link className="primary-link" href={overlay.route}>
              Conectar mi jarra
            </Link>
          ) : (
            <a className="primary-link" href={overlay.route}>
              Abrir overlay
            </a>
          )}
          <a className="secondary-link" href={overlay.panel}>
            Probar efectos
          </a>
        </div>
      </div>
    </article>
  );
}
