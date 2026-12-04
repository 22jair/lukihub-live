import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAuthState } from '../../features/auth/server';
import { LiveConnectionPanel } from '../../features/live/components/live-connection-panel';

export const metadata: Metadata = {
  title: 'Conectar TikTok LIVE',
  robots: { index: false, follow: false },
};

export default async function LivePage() {
  const state = await getAuthState();

  if (state.status !== 'authenticated') {
    redirect(state.status === 'unavailable' ? '/login?error=session' : '/login');
  }

  return (
    <main className="page-width live-page">
      <h1>Conecta tu live.</h1>
      <p>
        Ingresa el usuario de TikTok que está transmitiendo y abre la jarra en LIVE
        Studio.
      </p>
      <LiveConnectionPanel />
    </main>
  );
}
