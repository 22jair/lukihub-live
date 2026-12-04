import Link from 'next/link';

export function SiteHeader() {
  return (
    <header className="site-header page-width">
      <Link className="brand" href="/" aria-label="LukiHub Live, inicio">
        <span className="brand-symbol" aria-hidden="true" />
        <span className="brand-name">LukiHub</span>
        <span className="brand-label">Live</span>
      </Link>
      <Link className="header-link" href="/live">
        Conectar TikTok LIVE
      </Link>
    </header>
  );
}
