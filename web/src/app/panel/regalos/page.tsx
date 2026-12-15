import type { Metadata } from 'next';
import { GiftCatalog } from '../../../features/gifts/gift-catalog';
import catalog from '../../../features/gifts/data/catalog.json';
import { getStudioAccess } from '../../../features/studio/access';
import { studioGifts } from '../../../features/studio/routes';
import styles from '../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Regalos globales' };

export default async function StudioGiftsPage() {
  await getStudioAccess(studioGifts);

  return (
    <>
      <header className={styles.heading}>
        <h1>Regalos globales</h1>
        <p>
          Explora los regalos globales de TikTok y encuentra sus imágenes, IDs y valores
          en monedas.
        </p>
      </header>
      <GiftCatalog gifts={catalog.gifts} />
    </>
  );
}
