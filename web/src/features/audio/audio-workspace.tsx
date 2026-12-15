'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  studioAudio,
  studioAudioReader,
  studioAudioLibrary,
  studioAudioStickers,
  studioAudioGifts,
  studioAudioVoices,
} from '../studio/routes';
import styles from './audio-workspace.module.css';

const sections = [
  { href: studioAudio, label: 'Fuente de audio' },
  { href: studioAudioLibrary, label: 'Mis audios' },
  { href: studioAudioStickers, label: 'Stickers' },
  { href: studioAudioGifts, label: 'Regalos' },
  { href: studioAudioVoices, label: 'Voces del chat' },
  { href: studioAudioReader, label: 'Lectura en esta PC' },
];

export function AudioWorkspace() {
  const pathname = usePathname();
  const [connected, setConnected] = useState<boolean | null | undefined>(undefined);

  useEffect(() => {
    let controller: AbortController | null = null;
    async function refresh() {
      if (document.hidden) return;
      controller?.abort();
      const current = new AbortController();
      controller = current;
      try {
        const response = await fetch('/api/audio-source/status', {
          cache: 'no-store',
          signal: current.signal,
        });
        if (!response.ok) throw new Error('Estado no disponible');
        const result = await response.json();
        setConnected(result.audioReady === true);
      } catch {
        if (!current.signal.aborted) setConnected(null);
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 15_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return (
    <div className={styles.workspace}>
      <div className={styles.sourceBar}>
        <div>
          <strong>Fuente de audio compartida</strong>
          <span>
            {connected === true
              ? 'Conectada · reproduce stickers, regalos y voces del catálogo'
              : connected === false
                ? 'Sin conectar · abre el enlace en LIVE Studio u OBS'
                : connected === null
                  ? 'No se pudo comprobar la fuente · revisa Conexiones'
                  : 'Comprobando la fuente de audio…'}
          </span>
        </div>
        {pathname !== studioAudio && (
          <Link href={studioAudio}>Ver enlace y configuración</Link>
        )}
      </div>
      <nav className={styles.tabs} aria-label="Secciones de audio">
        {sections.map((section) => (
          <Link
            key={section.href}
            href={section.href}
            aria-current={pathname === section.href ? 'page' : undefined}
            data-active={pathname === section.href}
          >
            {section.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
