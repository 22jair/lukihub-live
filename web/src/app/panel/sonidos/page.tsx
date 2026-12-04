import type { Metadata } from 'next';
import Link from 'next/link';
import { getAppOrigin } from '../../../features/auth/config';
import { getStudioAccess } from '../../../features/studio/access';
import { studioConnections, studioSounds } from '../../../features/studio/routes';
import {
  getSoundSourceUrl,
  SoundSourceMigrationRequiredError,
} from '../../../features/emote-sounds/repository';
import { EmoteSoundsPanel } from '../../../features/emote-sounds/components/emote-sounds-panel';
import styles from '../../../features/studio/studio.module.css';

export const metadata: Metadata = {
  title: 'Sonidos de emotes',
};

export default async function EmoteSoundsPage() {
  const access = await getStudioAccess(studioSounds);
  let link: string | undefined;
  let message = '';

  try {
    link = await getSoundSourceUrl(access.user.id, getAppOrigin());
  } catch (error) {
    message =
      error instanceof SoundSourceMigrationRequiredError
        ? 'Falta aplicar la migración de Sonidos de emotes en el Supabase al que apunta esta web.'
        : 'No pudimos preparar tu fuente de audio. Recarga la página para reintentar.';
  }

  return (
    <>
      <header className={styles.heading}>
        <h1>Sonidos de emotes</h1>
        <p>Asigna un sonido a los stickers del chat de tu LIVE.</p>
        <Link className={styles.textLink} href={studioConnections}>
          Ir a Conexiones
        </Link>
      </header>
      {link ? <EmoteSoundsPanel sourceUrl={link} /> : <p role="alert">{message}</p>}
    </>
  );
}
