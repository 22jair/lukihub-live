import type { Metadata } from 'next';
import { ChatVoicePanel } from '../../../../features/chat-voice/chat-voice-panel';
import { getChatVoiceSettings } from '../../../../features/chat-voice/settings-repository';
import { getStudioAccess } from '../../../../features/studio/access';
import { studioAudioVoices } from '../../../../features/studio/routes';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Voces del chat' };

export default async function AudioVoicesPage() {
  const { account } = await getStudioAccess(studioAudioVoices);
  const settings = await getChatVoiceSettings(account.userId).catch(() => null);
  return (
    <>
      <header className={styles.heading}>
        <h1>Voces del chat</h1>
        <p>Prueba las voces y decide quién puede usar cada comando en tu LIVE.</p>
      </header>
      <ChatVoicePanel
        section="catalog"
        initialVoiceAudiences={settings?.voiceRules ?? null}
        initialAudience={
          settings
            ? { audience: settings.audience, minimumFanLevel: settings.minimumFanLevel }
            : null
        }
      />
    </>
  );
}
