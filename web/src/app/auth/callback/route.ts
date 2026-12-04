import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAppOrigin, getAuthConfig } from '../../../features/auth/config';
import { createServerAuthClient } from '../../../features/auth/server';
import { activateLiveSession } from '../../../features/live/lifecycle';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  let authenticated = false;
  let liveFailed = false;

  if (code && !request.nextUrl.searchParams.has('error') && getAuthConfig()) {
    try {
      const supabase = await createServerAuthClient(true);
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      authenticated = !error;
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
  const path = !authenticated
    ? '/login?error=callback'
    : liveFailed
      ? '/login?error=live-unavailable'
      : '/live';
  const response = NextResponse.redirect(new URL(path, getAppOrigin()), 303);
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
