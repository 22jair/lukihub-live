import type { Metadata } from 'next';
import Link from 'next/link';
import { AudioLibraryPanel } from '../../../../features/audio-library/audio-library-panel';
import { getStudioAccess } from '../../../../features/studio/access';
import {
  studioAudioLibrary,
  studioAudioStickers,
} from '../../../../features/studio/routes';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Mis audios' };

export default async function AudioLibraryPage() {
  await getStudioAccess(studioAudioLibrary);
  return (
    <>
      <header className={styles.heading}>
        <h1>Mis audios</h1>
        <p>Sube y escucha los sonidos de tu biblioteca compartida.</p>
        <Link className={styles.textLink} href={studioAudioStickers}>
          Asignar sonidos a stickers
        </Link>
      </header>
      <AudioLibraryPanel />
    </>
  );
}
