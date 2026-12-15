import type { Metadata } from 'next';
import Link from 'next/link';
import { getAppOrigin } from '../../../features/auth/config';
import {
  getSoundSourceUrl,
  SoundSourceMigrationRequiredError,
} from '../../../features/emote-sounds/repository';
import { AudioSourceCard } from '../../../features/audio/audio-source-card';
import { getStudioAccess } from '../../../features/studio/access';
import {
  studioAudio,
  studioAudioLibrary,
  studioAudioStickers,
  studioAudioGifts,
  studioAudioVoices,
} from '../../../features/studio/routes';
import styles from '../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Fuente de audio' };

export default async function AudioSourcePage() {
  const access = await getStudioAccess(studioAudio);
  let link: string | undefined;
  let message = '';
  try {
    link = await getSoundSourceUrl(access.user.id, getAppOrigin());
  } catch (error) {
    message =
      error instanceof SoundSourceMigrationRequiredError
        ? 'Falta aplicar la migración de la fuente de audio en Supabase.'
        : 'No pudimos preparar tu fuente de audio. Recarga la página para reintentar.';
  }
  return (
    <>
      <header className={styles.heading}>
        <h1>Fuente de audio</h1>
        <p>
          Conecta una vez la fuente que reproduce stickers, regalos y voces del catálogo.
        </p>
      </header>
      {link ? <AudioSourceCard sourceUrl={link} /> : <p role="alert">{message}</p>}
      <div className={styles.cards} style={{ marginTop: 20 }}>
        <Link className={styles.cardLink} href={studioAudioLibrary}>
          <h2>Mis audios</h2>
          <p>Sube y escucha tus MP3 en una biblioteca compartida.</p>
        </Link>
        <Link className={styles.cardLink} href={studioAudioStickers}>
          <h2>Configurar stickers</h2>
          <p>Asigna tus MP3 y define quién puede activar cada sonido.</p>
        </Link>
        <Link className={styles.cardLink} href={studioAudioGifts}>
          <h2>Configurar regalos</h2>
          <p>Elige qué sonido reproduce cada regalo al terminar su racha.</p>
        </Link>
        <Link className={styles.cardLink} href={studioAudioVoices}>
          <h2>Configurar voces</h2>
          <p>Busca voces del catálogo, prueba comandos y ajusta sus audiencias.</p>
        </Link>
      </div>
    </>
  );
}
