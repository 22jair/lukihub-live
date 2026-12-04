import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAppOrigin } from '../../../features/auth/config';
import { getLiveAccess } from '../../../features/live/lifecycle';
import {
  getSoundSourceUrl,
  SoundSourceMigrationRequiredError,
} from '../../../features/emote-sounds/repository';
import { EmoteSoundsPanel } from '../../../features/emote-sounds/components/emote-sounds-panel';

import styles from '../../../features/emote-sounds/components/emote-sounds.module.css';

export const metadata: Metadata = {
  title: 'Sonidos de emotes',
  robots: { index: false, follow: false },
};

export default async function EmoteSoundsPage() {
  const access = await getLiveAccess();
  if (access.status === 'anonymous' || access.status === 'replaced')
    redirect(access.status === 'replaced' ? '/login?error=session-replaced' : '/login');
  let link: string | undefined;
  let message =
    'No pudimos comprobar tu sesión de Live. Recarga la página para reintentar.';

  if (access.status === 'active') {
    try {
      link = await getSoundSourceUrl(access.user.id, getAppOrigin());
    } catch (error) {
      message =
        error instanceof SoundSourceMigrationRequiredError
          ? 'Falta aplicar la migración de Sonidos de emotes en el Supabase al que apunta esta web.'
          : 'No pudimos preparar tu fuente de audio. Recarga la página para reintentar.';
    }
  }

  return (
    <main className={styles.page}>
      <Link className={styles.back} href="/live">
        ← Conexión de TikTok LIVE
      </Link>
      <h1>
        Sonidos de <em>emotes</em>
      </h1>
      <p>Asigna un sonido a un sticker del chat de tu LIVE.</p>
      {link ? <EmoteSoundsPanel sourceUrl={link} /> : <p role="alert">{message}</p>}
    </main>
  );
}
