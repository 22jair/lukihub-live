import type { Metadata } from 'next';
import styles from '../../features/live/components/live-connection-panel.module.css';
import { redirect } from 'next/navigation';
import { getLiveAccess } from '../../features/live/lifecycle';
import { getAppOrigin } from '../../features/auth/config';
import { getOrCreateJarLink } from '../../features/live/links-repository';
import { createPermanentJarUrl } from '../../features/live/links';
import { LiveConnectionPanel } from '../../features/live/components/live-connection-panel';
import { getLiveSettings } from '../../features/live/settings-repository';

export const metadata: Metadata = {
  title: 'Conectar TikTok LIVE',
  robots: { index: false, follow: false },
};

export default async function LivePage() {
  const state = await getLiveAccess();

  if (state.status === 'unavailable') {
    return (
      <main className={styles.page}>
        <p role="alert">
          No pudimos preparar tu sesión de Live. Comprueba la conexión y el backend.
        </p>
        <a href="/live">Reintentar</a>
      </main>
    );
  }
  if (state.status !== 'active') {
    redirect(state.status === 'replaced' ? '/login?error=session-replaced' : '/login');
  }

  const [settings, link] = await Promise.all([
    getLiveSettings(state.user.id),
    getOrCreateJarLink(state.user.id).catch(() => null),
  ]);

  return (
    <main className={styles.page}>
      <header className={styles.intro}>
        <h1>
          Conecta tu <em>LIVE</em>
        </h1>
        <p>
          Vincula tu cuenta de TikTok para recibir regalos y stickers en tus overlays.
        </p>
      </header>
      {settings.ok && link ? (
        <LiveConnectionPanel
          key={state.user.id}
          initialUsername={settings.username}
          permanentJarUrl={createPermanentJarUrl(link, getAppOrigin())}
        />
      ) : (
        <section role="alert">
          <p>
            No pudimos cargar tu configuración o preparar tu enlace. Vuelve a intentarlo.
          </p>
          <a className="secondary-link" href="/live">
            Volver a cargar
          </a>
        </section>
      )}
    </main>
  );
}
