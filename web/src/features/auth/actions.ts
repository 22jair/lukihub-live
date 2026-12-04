'use server';

import { redirect } from 'next/navigation';
import { getAppOrigin, getAuthConfig } from './config';
import { createServerAuthClient } from './server';
import { stopLiveSession } from '../live/lifecycle';

export async function signInWithGoogle() {
  if (!getAuthConfig()) {
    redirect('/login?error=configuration');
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
    if (!error) target = data.url;
  } catch {
    // Se muestra un mensaje propio, sin filtrar tokens ni errores del proveedor.
  }

  // redirect lanza una excepcion interna de Next; permanece fuera del try/catch.
  redirect(target || '/login?error=signin');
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
