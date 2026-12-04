import { redirect } from 'next/navigation';
import { studioSounds } from '../../../features/studio/routes';

export default function LegacySoundsPage() {
  redirect(studioSounds);
}
