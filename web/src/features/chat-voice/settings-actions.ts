'use server';

import { getChatVoice } from '../../../public/shared/chat-voices.mjs';
import { parseAudienceRule } from '../../../public/shared/live-audience.mjs';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';
import { controlBackend } from '../live/backend-control';
import { getLiveAccess } from '../live/lifecycle';
import { storeChatVoiceSettings } from './settings-repository';

type SaveResult =
  | { status: 'error'; message: string }
  | { status: 'saved' | 'pending'; rule: AudienceRule; message: string };

export async function saveChatVoiceAudience(
  input: AudienceRule,
  voice: string = 'browser',
): Promise<SaveResult> {
  const auth = await getLiveAccess();
  if (auth.status !== 'active') {
    return {
      status: 'error',
      message: 'Inicia sesión de nuevo para guardar la audiencia.',
    };
  }

  const rule = parseAudienceRule(input?.audience, input?.minimumFanLevel);
  if (!rule || (voice !== 'browser' && !getChatVoice(voice))) {
    return {
      status: 'error',
      message: 'Elige una audiencia y un nivel de Quiéreme válidos.',
    };
  }

  let saved;
  try {
    saved = await storeChatVoiceSettings(auth.account.userId, rule, voice);
  } catch {
    return {
      status: 'error',
      message: 'No pudimos guardar la audiencia. Intenta otra vez.',
    };
  }

  try {
    await controlBackend('chat-session', auth.account, undefined, undefined, saved);
    return { status: 'saved', rule, message: 'Audiencia guardada.' };
  } catch {
    return {
      status: 'pending',
      rule,
      message: 'Audiencia guardada. Vuelve a activar la lectura para aplicarla.',
    };
  }
}
