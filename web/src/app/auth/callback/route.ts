import { studioDestination, studioLogin } from '../../../features/studio/routes';
import { STUDIO_DESTINATION_COOKIE } from '../../../features/auth/studio-destination-cookie';
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAppOrigin, getAuthConfig } from '../../../features/auth/config';
import { createServerAuthClient } from '../../../features/auth/server';
import { activateLiveSession } from '../../../features/live/lifecycle';
import { hasBetaAccess } from '../../../features/auth/beta-access';

export async function GET(request: NextRequest) {
  const destination = studioDestination(
    request.cookies.get(STUDIO_DESTINATION_COOKIE)?.value,
  );
  const code = request.nextUrl.searchParams.get('code');
  let authenticated = false;
  let liveFailed = false;
  let betaDenied = false;

  if (code && !request.nextUrl.searchParams.has('error') && getAuthConfig()) {
    try {
      const supabase = await createServerAuthClient(true);
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const { data: userData, error: userError } = await supabase.auth.getUser();
        authenticated = !userError && hasBetaAccess(userData.user?.email);
        betaDenied = !userError && !authenticated;
        if (betaDenied) await supabase.auth.signOut({ scope: 'local' });
      }
      if (authenticated) {
        try {
          await activateLiveSession();
        } catch {
          liveFailed = true;
        }
      }
    } catch {
      // Un codigo vencido o una falla de red permite volver a intentar el login.
    }
  }

  // Destinos propios y fijos: no se aceptan redirecciones arbitrarias del URL.
  const path = betaDenied
    ? studioLogin(destination, 'beta')
    : !authenticated
      ? studioLogin(destination, 'callback')
      : liveFailed
        ? studioLogin(destination, 'live-unavailable')
        : destination;
  const response = NextResponse.redirect(new URL(path, getAppOrigin()), 303);
  response.cookies.set(STUDIO_DESTINATION_COOKIE, '', {
    path: '/auth/callback',
    maxAge: 0,
  });
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
