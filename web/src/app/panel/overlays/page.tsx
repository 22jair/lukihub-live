import type { Metadata } from 'next';
import Link from 'next/link';
import { OverlayPreview } from '../../../features/catalog/components/overlay-preview';
import { overlays } from '../../../features/catalog/overlays';
import { getStudioAccess } from '../../../features/studio/access';
import { studioOverlays } from '../../../features/studio/routes';
import styles from '../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Overlays' };

export default async function StudioOverlaysPage() {
  await getStudioAccess(studioOverlays);

  return (
    <>
      <header className={styles.heading}>
        <h1>Overlays</h1>
        <p>Elige una escena para tu directo.</p>
      </header>
      <div className={styles.cards}>
        {overlays.map((overlay) => (
          <article className={styles.card} key={overlay.id}>
            <h2>{overlay.studioName}</h2>
            <p>{overlay.description}</p>
            <OverlayPreview name={overlay.studioName} src={overlay.preview} />
            <div className={styles.actions}>
              <Link className="primary-link" href={overlay.studioPath}>
                Configurar
              </Link>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
