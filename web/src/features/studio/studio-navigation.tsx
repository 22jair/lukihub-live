'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { overlays } from '../catalog/overlays';
import {
  studioHome,
  studioOverlays,
  studioGifts,
  studioAudio,
  studioAudioLibrary,
  studioAudioStickers,
  studioAudioGifts,
  studioAudioVoices,
  studioAudioReader,
  studioConnections,
} from './routes';
import styles from './studio.module.css';

export function StudioNavigation() {
  const pathname = usePathname();
  const mobileMenu = useRef<HTMLDetailsElement>(null);

  function items() {
    const link = (href: string, label: string, section = false) => (
      <Link
        key={href}
        href={href}
        aria-current={pathname === href ? 'page' : undefined}
        data-active={pathname === href || (section && pathname.startsWith(href + '/'))}
        onClick={() => {
          if (mobileMenu.current) mobileMenu.current.open = false;
        }}
      >
        {label}
      </Link>
    );

    return (
      <>
        {link(studioHome, 'Inicio')}
        {link(studioOverlays, 'Overlays', true)}
        <div className={styles.subnav}>
          {overlays.map((overlay) => link(overlay.studioPath, overlay.studioName))}
        </div>
        {link(studioAudio, 'Audio', true)}
        <div className={styles.subnav}>
          {link(studioAudioLibrary, 'Mis audios')}
          {link(studioAudioStickers, 'Stickers')}
          {link(studioAudioGifts, 'Regalos')}
          {link(studioAudioVoices, 'Voces del chat')}
          {link(studioAudioReader, 'Lectura en esta PC')}
        </div>
        {link(studioGifts, 'Regalos')}
        <p className={styles.groupLabel}>Configuración</p>
        {link(studioConnections, 'Conexiones')}
      </>
    );
  }

  return (
    <nav aria-label="Mi estudio" className={styles.navigation}>
      <div className={styles.desktopNav}>{items()}</div>
      <details ref={mobileMenu} className={styles.mobileNav}>
        <summary>Menú del estudio</summary>
        {items()}
      </details>
    </nav>
  );
}
