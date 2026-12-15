import { getAppOrigin } from '../../../features/auth/config';
import {
  AudienceInputError,
  readAudienceForm,
} from '../../../features/audience/read-form';
import { createServerAuthClient } from '../../../features/auth/server';
import { getLiveAccess } from '../../../features/live/lifecycle';
import { controlBackend, LiveControlError } from '../../../features/live/backend-control';
import { ensureLiveRuntime } from '../../../features/live/runtime';
import { SoundInputError } from '../../../features/audio-library/model';
import { readAudioForm } from '../../../features/audio-library/read-form';
import { getAudioAssets, previewAsset } from '../../../features/audio-library/repository';
import { isGiftId } from '../../../features/gift-sounds/model';
import {
  deleteGiftSoundRule,
  getGiftSoundRule,
  getGiftSoundRules,
  saveGiftSoundRule,
} from '../../../features/gift-sounds/repository';
import catalog from '../../../features/gifts/data/catalog.json';

const giftIds = new Set(catalog.gifts.map((gift) => gift.id));
const headers = { 'Cache-Control': 'private, no-store' };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });

function failure(error: unknown) {
  if (error instanceof SoundInputError || error instanceof AudienceInputError)
    return json({ error: error.message }, 400);
  if (error instanceof LiveControlError) return json({ error: error.message }, 409);
  return json(
    {
      error:
        'No pudimos cargar o guardar los sonidos de regalos. Revisa la conexión y la migración de Supabase.',
    },
    503,
  );
}

function readSetting(value: FormDataEntryValue | null, maximum: number) {
  if (typeof value !== 'string' || !/^\d{1,3}$/.test(value) || Number(value) > maximum)
    throw new SoundInputError('Revisa el volumen y el tiempo de espera.');
  return Number(value);
}

export async function GET() {
  const access = await getLiveAccess();
  if (access.status !== 'active') return json({ error: 'Inicia sesión de nuevo.' }, 401);
  try {
    const client = await createServerAuthClient();
    const [rules, assets] = await Promise.all([
      getGiftSoundRules(client, access.user.id),
      getAudioAssets(client, access.user.id),
    ]);
    return json({ rules, assets });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin())
    return json({ error: 'Origen no permitido.' }, 403);
  const access = await getLiveAccess();
  if (access.status !== 'active') return json({ error: 'Inicia sesión de nuevo.' }, 401);
  try {
    const form = await readAudioForm(request);
    const action = form.get('action');
    if (action === 'initialize') {
      await ensureLiveRuntime(access.account, request.signal);
      return json({ ok: true });
    }
    if (!['save', 'delete', 'preview', 'test'].includes(String(action)))
      return json({ error: 'Acción no disponible.' }, 404);
    const giftId = form.get('giftId');
    if (!isGiftId(giftId)) throw new SoundInputError('Selecciona un regalo válido.');
    const client = await createServerAuthClient(true);
    if (action === 'preview' || action === 'test') {
      const rule = await getGiftSoundRule(client, access.user.id, giftId);
      if (action === 'preview')
        return json({
          url: await previewAsset(client, access.user.id, rule.audio_path),
          volume: rule.volume,
        });
      await controlBackend('gift-test', access.account, undefined, request.signal, {
        giftId,
      });
      return json({ ok: true });
    }
    if (action === 'save') {
      if (!giftIds.has(giftId))
        throw new SoundInputError('Selecciona un regalo del catálogo.');
      await saveGiftSoundRule(client, access.user.id, {
        giftId,
        path: String(form.get('path') ?? ''),
        volume: readSetting(form.get('volume'), 100),
        cooldown: readSetting(form.get('cooldown'), 30),
        enabled: form.get('enabled') === 'on',
        ...readAudienceForm(form),
      });
    } else await deleteGiftSoundRule(client, access.user.id, giftId);
    const synced = await controlBackend(
      'gift-rules-changed',
      access.account,
      undefined,
      request.signal,
    ).then(
      () => true,
      () => false,
    );
    return json({ ok: true, synced });
  } catch (error) {
    return failure(error);
  }
}
