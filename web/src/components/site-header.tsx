import Link from 'next/link';
import { getAuthState } from '../features/auth/server';
import { studioHome } from '../features/studio/routes';
import styles from '../features/auth/components/auth.module.css';

export async function SiteHeader() {
  const auth = await getAuthState();
  const signedIn = auth.status === 'authenticated';

  return (
    <header className="site-header page-width">
      <Link className="brand" href="/" aria-label="LukiHub Live, inicio">
        <span className="brand-symbol" aria-hidden="true" />
        <span className="brand-name">LukiHub</span>
        <span className="brand-label">Live</span>
      </Link>
      <nav className={styles.headerActions} aria-label="Navegación principal">
        <Link className="header-link" href="/#overlays">
          Overlays
        </Link>
        <Link className="header-link" href="/#sonidos">
          Sonidos
        </Link>
        <Link className="header-link" href="/#como-funciona">
          Cómo funciona
        </Link>
        <Link
          className={styles.loginLink}
          href={signedIn ? studioHome : '/login'}
          prefetch={false}
        >
          {signedIn ? 'Entrar a mi estudio' : 'Iniciar sesión'}
        </Link>
      </nav>
    </header>
  );
}
