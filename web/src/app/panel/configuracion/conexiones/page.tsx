import type { Metadata } from 'next';
import { getLiveSettings } from '../../../../features/live/settings-repository';
import { LiveConnectionPanel } from '../../../../features/live/components/live-connection-panel';
import { getStudioAccess } from '../../../../features/studio/access';
import { studioConnections } from '../../../../features/studio/routes';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Conexiones' };

export default async function ConnectionsPage() {
  const access = await getStudioAccess(studioConnections);
  const settings = await getLiveSettings(access.user.id);

  return (
    <div className={styles.narrow}>
      <header className={styles.heading}>
        <h1>Conexiones</h1>
        <p>Conecta TikTok LIVE para recibir regalos y stickers durante tu directo.</p>
      </header>
      {settings.ok ? (
        <LiveConnectionPanel key={access.user.id} initialUsername={settings.username} />
      ) : (
        <section className={styles.card} role="alert">
          <p>No pudimos cargar tu configuración de TikTok LIVE.</p>
          <a className="secondary-link" href={studioConnections}>
            Volver a cargar
          </a>
        </section>
      )}
    </div>
  );
}
