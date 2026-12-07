import { redirect } from 'next/navigation';
import { studioAudioStickers } from '../../../features/studio/routes';

export default function LegacySoundsPage() {
  redirect(studioAudioStickers);
}
