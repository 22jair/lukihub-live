import type { NextRequest } from 'next/server';
import { updateAuthSession } from './features/auth/proxy';

export async function proxy(request: NextRequest) {
  return updateAuthSession(request);
}

export const config = {
  // Los overlays y sus recursos son fuentes independientes de la cuenta web.
  matcher: [
    '/((?!_next|overlays|shared|api/overlay-source(?:/|$)|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|css|js|map)$).*)',
  ],
};
