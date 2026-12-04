import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAuthState } from '../../features/auth/server';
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
  const state = await getAuthState();

  if (state.status !== 'authenticated') {
    redirect(state.status === 'unavailable' ? '/login?error=session' : '/login');
  }

  const [settings, link] = await Promise.all([
    getLiveSettings(state.user.id),
    getOrCreateJarLink(state.user.id).catch(() => null),
  ]);

  return (
    <main className="page-width live-page">
      <h1>Conecta tu live.</h1>
      <p>
        Ingresa el usuario de TikTok que está transmitiendo y abre la jarra en LIVE
        Studio.
      </p>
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
