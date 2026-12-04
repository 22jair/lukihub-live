import 'server-only';
import { createServerClient } from '@supabase/ssr';
import type { CookieMethodsServer } from '@supabase/ssr';
import { getAuthConfig } from './config';

// Cada solicitud crea su propio cliente. Ninguna sesion se comparte en memoria.
export function createAuthClient(cookies: CookieMethodsServer) {
  const config = getAuthConfig();

  if (!config) {
    throw new Error('Falta configurar Supabase.');
  }

  return createServerClient(config.url, config.publishableKey, {
    cookieOptions: {
      path: '/',
      sameSite: 'lax',
      secure: config.origin.startsWith('https:'),
      // El login vive en el servidor; no hay un SDK de Auth en el navegador.
      httpOnly: true,
    },
    cookies,
    global: {
      fetch(input, init) {
        const signals = [AbortSignal.timeout(10_000)];
        if (init?.signal) signals.push(init.signal);

        return fetch(input, {
          ...init,
          cache: 'no-store',
          signal: AbortSignal.any(signals),
        });
      },
    },
  });
}
