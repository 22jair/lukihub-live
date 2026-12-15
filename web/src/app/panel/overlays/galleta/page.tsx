import type { Metadata } from 'next';
import { FortuneDemo } from '../../../../features/fortune-cookie/fortune-demo';
import { getStudioAccess } from '../../../../features/studio/access';
import { getFortuneSettings } from '../../../../features/fortune-cookie/repository';
import { getOrCreateJarLink } from '../../../../features/live/links-repository';
import { getAppOrigin } from '../../../../features/auth/config';
import catalog from '../../../../features/gifts/data/catalog.json';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Galleta de la suerte' };

export default async function FortuneCookiePage() {
  const access = await getStudioAccess('/panel/overlays/galleta');
  try {
    const [settings, link] = await Promise.all([
      getFortuneSettings(access.user.id),
      getOrCreateJarLink(access.user.id),
    ]);
    const url = new URL('/overlays/fortune-cookie/index.html', getAppOrigin());
    url.searchParams.set('overlay', link.id);
    url.hash = new URLSearchParams({ key: link.key }).toString();
    return (
      <FortuneDemo
        initialSettings={settings}
        sourceUrl={url.href}
        gifts={catalog.gifts.map(({ id, name }) => ({ id, name }))}
      />
    );
  } catch {
    return (
      <section className={styles.card} role="alert">
        <h1>Galleta de la suerte</h1>
        <p>No pudimos cargar tu configuración.</p>
        <a className="secondary-link" href="/panel/overlays/galleta">
          Volver a cargar
        </a>
      </section>
    );
  }
}
