import Link from 'next/link';
import { AccountMenu } from '../features/auth/components/account-menu';
import styles from '../features/auth/components/auth.module.css';

export function SiteHeader() {
  return (
    <header className="site-header page-width">
      <Link className="brand" href="/" aria-label="LukiHub Live, inicio">
        <span className="brand-symbol" aria-hidden="true" />
        <span className="brand-name">LukiHub</span>
        <span className="brand-label">Live</span>
      </Link>
      <div className={styles.headerActions}>
        <Link className="header-link" href="/live/sonidos" prefetch={false}>
          Sonidos de emotes
        </Link>
        <Link className="header-link" href="/live" prefetch={false}>
          Conectar TikTok LIVE
        </Link>
        <AccountMenu />
      </div>
    </header>
  );
}
