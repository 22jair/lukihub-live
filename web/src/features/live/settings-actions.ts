'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getAuthState } from '../auth/server';
import { normalizeTikTokUsername } from './settings';
import type { SaveLiveSettingsState } from './settings';
import { storeLiveSettings } from './settings-repository';

export async function saveLiveSettings(
  _previous: SaveLiveSettingsState,
  formData: FormData,
): Promise<SaveLiveSettingsState> {
  // Cada accion verifica la identidad; nunca acepta un propietario del formulario.
  const auth = await getAuthState();
  if (auth.status === 'anonymous' || auth.status === 'unconfigured') redirect('/login');
  if (auth.status !== 'authenticated') {
    return {
      status: 'error',
      message: 'No pudimos verificar tu sesión. Intenta otra vez.',
    };
  }

  const username = normalizeTikTokUsername(formData.get('username'));
  if (username === null) {
    return {
      status: 'error',
      message:
        'Ingresa solo el usuario de TikTok: hasta 32 letras, números, puntos o guiones bajos.',
    };
  }

  const saved = await storeLiveSettings(auth.user.id, username);
  if (!saved) {
    return {
      status: 'error',
      message: 'No pudimos guardar tu configuración. Intenta otra vez.',
    };
  }

  revalidatePath('/live');
  return { status: 'saved', message: 'Configuración guardada.', username };
}
