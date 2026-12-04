import { overlays } from '../overlays';
import { OverlayCard } from './overlay-card';

export function OverlayCollection() {
  return (
    <section className="collection" id="collection" aria-labelledby="collection-title">
      <div className="list-heading">
        <div>
          <p className="eyebrow">HECHOS PARA COMPARTIR</p>
          <h2 id="collection-title">
            La colección <span>{overlays.length}</span>
          </h2>
        </div>
        <p>Elige tu próxima escena.</p>
      </div>
      <div className="catalog">
        {overlays.map((overlay) => (
          <OverlayCard key={overlay.id} overlay={overlay} />
        ))}
      </div>
    </section>
  );
}
