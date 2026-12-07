import type { Metadata } from 'next';
import Link from 'next/link';
import { EmoteSoundsPanel } from '../../../../features/emote-sounds/components/emote-sounds-panel';
import { getStudioAccess } from '../../../../features/studio/access';
import {
  studioAudioStickers,
  studioConnections,
} from '../../../../features/studio/routes';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Audio de stickers' };

export default async function AudioStickersPage() {
  await getStudioAccess(studioAudioStickers);
  return (
    <>
      <header className={styles.heading}>
        <h1>Stickers</h1>
        <p>Asigna un MP3 y una audiencia a cada sticker de tu LIVE.</p>
        <Link className={styles.textLink} href={studioConnections}>
          Ir a Conexiones
        </Link>
      </header>
      <EmoteSoundsPanel />
    </>
  );
}
