import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { AccountMenu } from '../../features/auth/components/account-menu';
import { getLiveAccess } from '../../features/live/lifecycle';
import { StudioLiveSession } from '../../features/studio/live-session-provider';
import { StudioConnectionStatus } from '../../features/studio/studio-connection-status';
import { StudioNavigation } from '../../features/studio/studio-navigation';
import { studioHome } from '../../features/studio/routes';
import styles from '../../features/studio/studio.module.css';

export const metadata: Metadata = {
  title: 'Mi estudio',
  robots: { index: false, follow: false },
};

export default async function StudioLayout({ children }: { children: ReactNode }) {
  const access = await getLiveAccess();
  // Each page checks access on navigation, since this layout can stay mounted.
  if (access.status !== 'active') return children;

  return (
    <StudioLiveSession key={access.account.sessionId}>
      <a className="skip-link" href="#contenido-estudio">
        Saltar al contenido
      </a>
      <div className={styles.shell}>
        <aside className={styles.sidebar}>
          <Link className={styles.studioBrand} href={studioHome}>
            <span className="brand-symbol" aria-hidden="true" />
            Mi estudio
          </Link>
          <StudioNavigation />
          <Link className={styles.publicLink} href="/">
            Volver a LukiHub Live
          </Link>
        </aside>
        <div className={styles.body}>
          <header className={styles.toolbar}>
            <StudioConnectionStatus />
            <AccountMenu />
          </header>
          <main id="contenido-estudio" className={styles.content} tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
    </StudioLiveSession>
  );
}
