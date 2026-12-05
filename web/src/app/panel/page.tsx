import Link from 'next/link';
import { overlays } from '../../features/catalog/overlays';
import { getStudioAccess } from '../../features/studio/access';
import { studioChatVoice, studioHome, studioSounds } from '../../features/studio/routes';
import styles from '../../features/studio/studio.module.css';

export default async function StudioPage() {
  await getStudioAccess(studioHome);

  return (
    <>
      <header className={styles.heading}>
        <h1>Mi estudio</h1>
        <p>Prepara tus overlays y sonidos para el próximo directo.</p>
      </header>
      <div className={styles.cards}>
        {overlays.map((overlay) => (
          <Link className={styles.cardLink} href={overlay.studioPath} key={overlay.id}>
            <h2>{overlay.studioName}</h2>
            <p>{overlay.description}</p>
          </Link>
        ))}
        <Link className={styles.cardLink} href={studioSounds}>
          <h2>Sonidos de emotes</h2>
          <p>Sube audios y asígnalos a los stickers del chat.</p>
        </Link>
        <Link className={styles.cardLink} href={studioChatVoice}>
          <h2>Chat por voz</h2>
          <p>Escucha los comentarios de TikTok con una voz de tu navegador.</p>
        </Link>
      </div>
    </>
  );
}
