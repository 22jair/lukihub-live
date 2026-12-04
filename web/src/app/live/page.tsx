import { redirect } from 'next/navigation';
import { studioConnections } from '../../features/studio/routes';

export default function LivePage() {
  redirect(studioConnections);
}
