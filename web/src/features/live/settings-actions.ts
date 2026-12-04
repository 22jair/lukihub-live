'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { studioConnections, studioLogin } from '../studio/routes';
import { getLiveAccess } from './lifecycle';
import { normalizeTikTokUsername } from './settings';
import type { SaveLiveSettingsState } from './settings';
import { storeLiveSettings } from './settings-repository';

export async function saveLiveSettings(
  _previous: SaveLiveSettingsState,
  formData: FormData,
): Promise<SaveLiveSettingsState> {
  // Cada accion verifica la identidad; nunca acepta un propietario del formulario.
  const auth = await getLiveAccess();
  if (auth.status === 'anonymous') redirect(studioLogin(studioConnections));
  if (auth.status === 'replaced')
    redirect(studioLogin(studioConnections, 'session-replaced'));
  if (auth.status !== 'active') {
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

  revalidatePath(studioConnections);
  return { status: 'saved', message: 'Configuración guardada.', username };
}
