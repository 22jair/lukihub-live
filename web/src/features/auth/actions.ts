'use server';

import { cookies } from 'next/headers';
import { studioDestination, studioLogin } from '../studio/routes';
import { STUDIO_DESTINATION_COOKIE } from './studio-destination-cookie';
import { redirect } from 'next/navigation';
import { getAppOrigin, getAuthConfig } from './config';
import { createServerAuthClient } from './server';
import { stopLiveSession } from '../live/lifecycle';

export async function signInWithGoogle(formData?: FormData) {
  const destination = studioDestination(formData?.get('next'));
  if (!getAuthConfig()) {
    redirect(studioLogin(destination, 'configuration'));
  }

  let target: string | null = null;

  try {
    const supabase = await createServerAuthClient(true);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: new URL('/auth/callback', getAppOrigin()).href,
        skipBrowserRedirect: true,
      },
    });
    if (!error && data.url) {
      const cookieStore = await cookies();
      cookieStore.set(STUDIO_DESTINATION_COOKIE, destination, {
        httpOnly: true,
        sameSite: 'lax',
        secure: new URL(getAppOrigin()).protocol === 'https:',
        path: '/auth/callback',
        maxAge: 600,
      });
      target = data.url;
    }
  } catch {
    // Se muestra un mensaje propio, sin filtrar tokens ni errores del proveedor.
  }

  // redirect lanza una excepcion interna de Next; permanece fuera del try/catch.
  redirect(target || studioLogin(destination, 'signin'));
}

export async function signOut() {
  let failed = false;

  try {
    await stopLiveSession();
    const supabase = await createServerAuthClient(true);
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    failed = Boolean(error);
  } catch {
    failed = true;
  }

  // No se anuncia un cierre exitoso si el proveedor no lo pudo completar.
  redirect(failed ? '/login?error=signout' : '/login?state=signed-out');
}
