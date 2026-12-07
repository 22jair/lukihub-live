import type { Metadata } from 'next';
import { ChatVoicePanel } from '../../../../features/chat-voice/chat-voice-panel';
import { getChatVoiceSettings } from '../../../../features/chat-voice/settings-repository';
import { getStudioAccess } from '../../../../features/studio/access';
import { studioAudioReader } from '../../../../features/studio/routes';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Lectura en esta PC' };

export default async function AudioReaderPage() {
  const { account } = await getStudioAccess(studioAudioReader);
  const settings = await getChatVoiceSettings(account.userId).catch(() => null);
  return (
    <>
      <header className={styles.heading}>
        <h1>Lectura en esta PC</h1>
        <p>Escucha el chat con la voz de tu navegador durante el directo.</p>
      </header>
      <ChatVoicePanel
        section="reader"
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
