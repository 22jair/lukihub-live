import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { getAuthConfig } from './config';
import { createAuthClient } from './supabase';
import { hasBetaAccess } from './beta-access';

export interface AccountUser {
  id: string;
  email: string;
  displayName: string;
}

export type AuthState =
  | { status: 'authenticated'; user: AccountUser }
  | { status: 'anonymous' | 'unavailable' | 'unconfigured'; user: null };

export async function createServerAuthClient(writeCookies = false) {
  const cookieStore = await cookies();

  return createAuthClient({
    getAll: () => cookieStore.getAll(),
    setAll(cookiesToSet) {
      // Proxy renueva las cookies antes de renderizar los Server Components.
      // Solo los Route Handlers y Server Actions pueden escribir aqui.
      if (writeCookies) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      }
    },
  });
}

export const getAuthState = cache(async (): Promise<AuthState> => {
  if (!getAuthConfig()) {
    return { status: 'unconfigured', user: null };
  }

  try {
    const supabase = await createServerAuthClient();
    // getSession() solo lee el almacenamiento; getUser() valida con Supabase.
    const { data, error } = await supabase.auth.getUser();

    if (error) {
      const invalidSession =
        error.name === 'AuthSessionMissingError' ||
        [400, 401, 403].includes(error.status || 0);

      return { status: invalidSession ? 'anonymous' : 'unavailable', user: null };
    }

    if (!data.user) {
      return { status: 'anonymous', user: null };
    }

    if (!hasBetaAccess(data.user.email)) {
      return { status: 'anonymous', user: null };
    }

    const { id, email, user_metadata } = data.user;
    const fullName = user_metadata?.full_name;

    return {
      status: 'authenticated',
      user: {
        id,
        email: email || '',
        // Metadatos de presentacion; nunca se usan para autorizar.
        displayName:
          typeof fullName === 'string' && fullName.trim()
            ? fullName.trim()
            : email || 'Tu cuenta',
      },
    };
  } catch {
    return { status: 'unavailable', user: null };
  }
});
