import type { Metadata } from 'next';
import { GiftSoundsPanel } from '../../../../features/gift-sounds/gift-sounds-panel';
import catalog from '../../../../features/gifts/data/catalog.json';
import { getStudioAccess } from '../../../../features/studio/access';
import { studioAudioGifts } from '../../../../features/studio/routes';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Audio de regalos' };

export default async function AudioGiftsPage({
  searchParams,
}: {
  searchParams: Promise<{ regalo?: string | string[] }>;
}) {
  await getStudioAccess(studioAudioGifts);
  const { regalo } = await searchParams;
  const initialGiftId =
    typeof regalo === 'string' && catalog.gifts.some((gift) => gift.id === regalo)
      ? regalo
      : '';
  return (
    <>
      <header className={styles.heading}>
        <h1>Regalos con audio</h1>
        <p>
          Haz que cada regalo se escuche a tu manera. Elige su sonido y quién puede
          activarlo.
        </p>
      </header>
      <GiftSoundsPanel gifts={catalog.gifts} initialGiftId={initialGiftId} />
    </>
  );
}
