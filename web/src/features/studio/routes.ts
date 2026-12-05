import { overlays } from '../catalog/overlays';

export const studioHome = '/panel';
export const studioOverlays = '/panel/overlays';
export const studioSounds = '/panel/sonidos';
export const studioChatVoice = '/panel/chat-voz';
export const studioConnections = '/panel/configuracion/conexiones';

const studioDestinations = new Set<string>([
  studioHome,
  studioOverlays,
  studioSounds,
  studioChatVoice,
  studioConnections,
  ...overlays.map((overlay) => overlay.studioPath),
]);

export function studioDestination(value: unknown) {
  return typeof value === 'string' && studioDestinations.has(value) ? value : studioHome;
}

export function studioLogin(destination: string, error?: string) {
  const query = new URLSearchParams();
  if (error) query.set('error', error);
  if (destination !== studioHome) query.set('next', destination);
  return query.size ? `/login?${query}` : '/login';
}
