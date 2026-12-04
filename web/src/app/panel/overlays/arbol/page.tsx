import type { Metadata } from 'next';
import { OverlayResolutionGuide } from '../../../../components/overlay-resolution-guide';
import { OverlayPreview } from '../../../../features/catalog/components/overlay-preview';
import { getAppOrigin } from '../../../../features/auth/config';
import { modTree as overlay } from '../../../../features/catalog/overlays';
import { getStudioAccess } from '../../../../features/studio/access';
import { OverlaySource } from '../../../../features/studio/overlay-source';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: overlay.studioName };

export default async function ModTreePage() {
  await getStudioAccess(overlay.studioPath);

  return (
    <div>
      <header className={styles.heading}>
        <h1>{overlay.studioName}</h1>
        <p>{overlay.description}</p>
      </header>
      <div className={styles.overlayDetail}>
        <OverlayPreview name={overlay.studioName} src={overlay.preview} interactive />
        <section className={styles.card}>
          <OverlaySource
            url={new URL(overlay.source, getAppOrigin()).href}
            openLabel="Abrir árbol"
          />
          <OverlayResolutionGuide size={overlay.size} />
        </section>
      </div>
    </div>
  );
}
