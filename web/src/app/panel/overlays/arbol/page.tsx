import type { Metadata } from 'next';
import { OverlayResolutionGuide } from '../../../../components/overlay-resolution-guide';
import { getAppOrigin } from '../../../../features/auth/config';
import { modTree as overlay } from '../../../../features/catalog/overlays';
import { getStudioAccess } from '../../../../features/studio/access';
import { OverlaySource } from '../../../../features/studio/overlay-source';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: overlay.studioName };

export default async function ModTreePage() {
  await getStudioAccess(overlay.studioPath);

  return (
    <div className={styles.narrow}>
      <header className={styles.heading}>
        <h1>{overlay.studioName}</h1>
        <p>{overlay.description}</p>
      </header>
      <section className={styles.card}>
        <OverlaySource
          url={new URL(overlay.source, getAppOrigin()).href}
          openLabel="Abrir árbol"
        />
        <OverlayResolutionGuide size={overlay.size} />
        <a
          className="secondary-link"
          href={overlay.panel}
          target="_blank"
          rel="noreferrer"
        >
          Probar efectos del árbol
        </a>
      </section>
    </div>
  );
}
