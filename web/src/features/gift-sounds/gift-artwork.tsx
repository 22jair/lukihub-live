import { useState } from 'react';
import type { Gift } from '../gifts/model';
import { GiftSoundIcon } from './gift-sound-icon';
import styles from './gift-sounds.module.css';

export function GiftArtwork({ gift, large = false }: { gift?: Gift; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={styles.artwork} data-large={large || undefined}>
      {gift?.image && !failed ? (
        // Local catalog images are already optimized and shared with the gift catalog.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={gift.image}
          alt=""
          width={large ? 64 : 40}
          height={large ? 64 : 40}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <GiftSoundIcon name="gift" />
      )}
    </span>
  );
}
