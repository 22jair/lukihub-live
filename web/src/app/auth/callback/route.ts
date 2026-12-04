import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAppOrigin, getAuthConfig } from '../../../features/auth/config';
import { createServerAuthClient } from '../../../features/auth/server';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  let authenticated = false;

  if (code && !request.nextUrl.searchParams.has('error') && getAuthConfig()) {
    try {
      const supabase = await createServerAuthClient(true);
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      authenticated = !error;
    } catch {
      // Un codigo vencido o una falla de red permite volver a intentar el login.
    }
  }

  // Destinos propios y fijos: no se aceptan redirecciones arbitrarias del URL.
  const path = authenticated ? '/live' : '/login?error=callback';
  const response = NextResponse.redirect(new URL(path, getAppOrigin()), 303);
  response.headers.set('Cache-Control', 'private, no-store');
  response.headers.set('Referrer-Policy', 'no-referrer');
  return response;
}
