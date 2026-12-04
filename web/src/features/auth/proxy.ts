import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAppOrigin, getAuthConfig } from './config';
import { createAuthClient } from './supabase';

export async function updateAuthSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  response.headers.set('Cache-Control', 'private, no-store');

  if (!getAuthConfig()) {
    return response;
  }

  const origin = getAppOrigin();
  const canonical = new URL(origin);
  const path = request.nextUrl.pathname;
  const accountRoute = path === '/login' || path.startsWith('/auth/') || path === '/live';
  const requestHost = request.headers.get('host') || request.nextUrl.host;

  // localhost y 127.0.0.1 no comparten cookies. OAuth usa siempre APP_URL.
  // NextURL normaliza las IP de loopback; Host conserva el nombre del navegador.
  if (
    accountRoute &&
    (requestHost !== canonical.host || request.nextUrl.protocol !== canonical.protocol)
  ) {
    const target = new URL(path + request.nextUrl.search, origin);
    response = NextResponse.redirect(target, 307);
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  const cacheHeaders: Record<string, string> = {};
  const supabase = createAuthClient({
    getAll: () => request.cookies.getAll(),
    setAll(cookiesToSet, headers) {
      cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
      const previousCookies = response.cookies.getAll();
      response = NextResponse.next({ request });
      previousCookies.forEach((cookie) => response.cookies.set(cookie));
      cookiesToSet.forEach(({ name, value, options }) => {
        response.cookies.set(name, value, options);
      });
      Object.assign(cacheHeaders, headers);
      Object.entries(cacheHeaders).forEach(([name, value]) => {
        response.headers.set(name, value);
      });
      response.headers.set('Cache-Control', 'private, no-store');
    },
  });

  try {
    // Renueva el token cuando hace falta. La pagina valida al usuario otra vez.
    await supabase.auth.getClaims();
  } catch {
    // Una caida de red no debe borrar cookies ni forzar un cierre de sesion.
  }

  return response;
}
