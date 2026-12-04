import 'server-only';
import { redirect } from 'next/navigation';
import { getLiveAccess } from '../live/lifecycle';
import { studioLogin } from './routes';

export async function getStudioAccess(path: string) {
  const access = await getLiveAccess();
  if (access.status === 'active') return access;
  if (access.status === 'unavailable') redirect(studioLogin(path, 'live-unavailable'));
  redirect(
    studioLogin(path, access.status === 'replaced' ? 'session-replaced' : undefined),
  );
}
