import Link from 'next/link';
import { overlays } from '../../features/catalog/overlays';
import { getStudioAccess } from '../../features/studio/access';
import { studioAudio, studioGifts, studioHome } from '../../features/studio/routes';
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
        <Link className={styles.cardLink} href={studioAudio}>
          <h2>Audio</h2>
          <p>Configura la fuente compartida, los stickers y las voces del chat.</p>
        </Link>
        <Link className={styles.cardLink} href={studioGifts}>
          <h2>Regalos</h2>
          <p>Consulta imágenes, IDs y monedas de los regalos globales de TikTok.</p>
        </Link>
      </div>
    </>
  );
}
