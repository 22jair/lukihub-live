import { overlays } from '../overlays';
import { OverlayCard } from './overlay-card';

export function OverlayCollection() {
  return (
    <section className="collection" id="overlays" aria-labelledby="collection-title">
      <div className="list-heading">
        <h2 id="collection-title">Overlays</h2>
      </div>
      <div className="catalog">
        {overlays.map((overlay) => (
          <OverlayCard key={overlay.id} overlay={overlay} />
        ))}
      </div>
    </section>
  );
}
