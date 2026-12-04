import type { Metadata } from 'next';
import Link from 'next/link';
import { getAppOrigin } from '../../../../features/auth/config';
import { giftJar as overlay } from '../../../../features/catalog/overlays';
import { createPermanentJarUrl } from '../../../../features/live/links';
import { getOrCreateJarLink } from '../../../../features/live/links-repository';
import { GiftJarPanel } from '../../../../features/live/components/gift-jar-panel';
import { getStudioAccess } from '../../../../features/studio/access';
import { studioConnections } from '../../../../features/studio/routes';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: overlay.studioName };

export default async function GiftJarPage() {
  const access = await getStudioAccess(overlay.studioPath);
  const link = await getOrCreateJarLink(access.user.id).catch(() => null);

  return (
    <div className={styles.narrow}>
      <header className={styles.heading}>
        <h1>{overlay.studioName}</h1>
        <p>Los regalos de tu directo caen en tu jarra.</p>
        <Link className={styles.textLink} href={studioConnections}>
          Ir a Conexiones
        </Link>
      </header>
      {link ? (
        <GiftJarPanel jarUrl={createPermanentJarUrl(link, getAppOrigin())} />
      ) : (
        <section className={styles.card} role="alert">
          <p>No pudimos preparar el enlace de tu jarra.</p>
          <a className="secondary-link" href={overlay.studioPath}>
            Volver a cargar
          </a>
        </section>
      )}
    </div>
  );
}
