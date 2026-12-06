import type { Metadata } from 'next';
import { ChatVoicePanel } from '../../../features/chat-voice/chat-voice-panel';
import { getChatVoiceSettings } from '../../../features/chat-voice/settings-repository';
import { getStudioAccess } from '../../../features/studio/access';
import { studioChatVoice } from '../../../features/studio/routes';
import styles from '../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: 'Chat por voz' };

export default async function ChatVoicePage() {
  const { account } = await getStudioAccess(studioChatVoice);
  const settings = await getChatVoiceSettings(account.userId).catch(() => null);

  return (
    <>
      <header className={styles.heading}>
        <h1>Chat por voz</h1>
        <p>Escucha los comentarios de TikTok mientras estás en directo.</p>
      </header>
      <ChatVoicePanel
        initialPjAudience={
          settings
            ? {
                audience: settings.pjAudience,
                minimumFanLevel: settings.pjMinimumFanLevel,
              }
            : null
        }
        initialHsAudience={
          settings
            ? { audience: settings.hsAudience, minimumFanLevel: settings.hsMinimumFanLevel }
            : null
        }
        initialAudience={
          settings
            ? { audience: settings.audience, minimumFanLevel: settings.minimumFanLevel }
            : null
        }
      />
    </>
  );
}
