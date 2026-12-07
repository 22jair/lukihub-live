import { redirect } from 'next/navigation';
import { studioAudioReader } from '../../../features/studio/routes';

export default function LegacyChatVoicePage() {
  redirect(studioAudioReader);
}
