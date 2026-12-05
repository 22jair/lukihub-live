import { getAppOrigin } from '../../../features/auth/config';
import { createServerAuthClient } from '../../../features/auth/server';
import { controlBackend, LiveControlError } from '../../../features/live/backend-control';
import type { LiveAccount } from '../../../features/live/backend-control';
import { ensureJarRuntime } from '../../../features/live/jar-runtime';
import { isLinkId } from '../../../features/live/links';
import { getLiveAccess } from '../../../features/live/lifecycle';
import {
  MAX_AUDIO_BYTES,
  MAX_FAN_LEVEL,
  isSoundAudience,
  soundAudienceGroups,
  readEmoteKey,
  readRemovableEmotes,
} from '../../../features/emote-sounds/model';
import type { DetectedEmote } from '../../../features/emote-sounds/model';
import {
  deleteSoundRule,
  uploadSound,
  previewAsset,
  getSoundSettings,
  previewSoundRule,
  removeEmote,
  removeEmotes,
  saveSoundRule,
  SoundInputError,
} from '../../../features/emote-sounds/repository';

// This cache contains panel metadata only. Access is checked before every lookup.
type Settings = Awaited<ReturnType<typeof getSoundSettings>>;
const settingsCache = new Map<
  string,
  {
    expires: number;
    observed: Map<string, string>;
    settings: Promise<Settings>;
  }
>();

function invalidateSettings(userId: string) {
  settingsCache.delete(userId);
}

function panelSettings(
  client: Awaited<ReturnType<typeof createServerAuthClient>>,
  userId: string,
  observed: DetectedEmote[],
) {
  const cached = settingsCache.get(userId);
  if (
    cached &&
    cached.expires > Date.now() &&
    observed.every(
      (emote) => cached.observed.get(emote.creatorId + ':' + emote.id) === emote.image,
    )
  )
    return cached.settings;

  const settings = getSoundSettings(client, userId, observed);
  const entry = {
    expires: Date.now() + 60_000,
    observed: new Map(
      observed.map((emote) => [emote.creatorId + ':' + emote.id, emote.image]),
    ),
    settings,
  };
  settingsCache.delete(userId);
  if (settingsCache.size >= 32) settingsCache.delete(settingsCache.keys().next().value!);
  settingsCache.set(userId, entry);
  void settings.catch(() => {
    if (settingsCache.get(userId) === entry) invalidateSettings(userId);
  });
  return settings;
}

const headers = { 'Cache-Control': 'private, no-store' };
const maxFormBytes = MAX_AUDIO_BYTES + 8_192;

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers });
}

function failure(error: unknown) {
  if (error instanceof SoundInputError) return json({ error: error.message }, 400);
  return json(
    {
      error:
        'No se pudo completar la acción. Revisa la conexión y las migraciones de Supabase.',
    },
    503,
  );
}

async function readForm(request: Request) {
  const reader = request.body?.getReader();
  if (!reader || !request.headers.get('content-type')?.startsWith('multipart/form-data;'))
    throw new SoundInputError('Formato de formulario inválido.');
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxFormBytes) {
        await reader.cancel();
        throw new SoundInputError('Selecciona un MP3 de hasta 2 MB.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(Buffer.concat(chunks), { headers: request.headers })
    .formData()
    .catch(() => {
      throw new SoundInputError('Formulario inválido.');
    });
}

function readSetting(value: FormDataEntryValue | null, max: number) {
  if (typeof value !== 'string' || !/^\d{1,3}$/.test(value) || Number(value) > max)
    throw new SoundInputError('Revisa el volumen y el tiempo de espera.');
  return Number(value);
}

function readAudience(form: FormData) {
  const audience = form.get('audience');
  if (audience === null) return {};
  if (!isSoundAudience(audience))
    throw new SoundInputError('Elige una audiencia válida.');

  if (!soundAudienceGroups(audience).includes('fan_club'))
    return { audience, minimumFanLevel: null };
  const level = form.get('minimumFanLevel');
  if (
    typeof level !== 'string' ||
    !/^[1-9]\d{0,2}$/.test(level) ||
    Number(level) > MAX_FAN_LEVEL
  )
    throw new SoundInputError('Ingresa un nivel mínimo válido de Quiéreme.');
  return { audience, minimumFanLevel: Number(level) };
}

export async function GET(request: Request) {
  const access = await getLiveAccess();
  if (access.status !== 'active') return json({ error: 'Inicia sesión de nuevo.' }, 401);
  try {
    const syncId = new URL(request.url).searchParams.get('sync');
    if (syncId !== null && !isLinkId(syncId)) {
      throw new SoundInputError('Sincronización no válida.');
    }
    const [state, client] = await Promise.all([
      controlBackend(
        'emote-catalog',
        access.account,
        undefined,
        request.signal,
        syncId ? { syncId } : undefined,
      ),
      createServerAuthClient(),
    ]);
    const observed = syncId ? (state.observed as DetectedEmote[]) : [];
    const settings = await panelSettings(client, access.user.id, observed);
    return json({
      ...settings,
      status: state.status,
      creatorIdentified: state.creatorIdentified,
      audioReady: state.audioReady,
      syncing: state.syncing === true,
    });
  } catch (error) {
    return failure(error);
  }
}

async function setEmoteSync(
  action: 'sync-start' | 'sync-stop',
  form: FormData,
  account: LiveAccount,
  signal: AbortSignal,
) {
  const syncId = form.get('syncId');
  if (!isLinkId(syncId)) {
    throw new SoundInputError('Sincronización no válida.');
  }
  try {
    const state = await controlBackend(`emote-${action}`, account, undefined, signal, {
      syncId,
    });
    if (action === 'sync-stop' && state.observed.length) {
      const client = await createServerAuthClient(true);
      await panelSettings(client, account.userId, state.observed);
    }
    return json({ syncing: state.syncing });
  } catch (error) {
    if (error instanceof LiveControlError) return json({ error: error.message }, 409);
    throw error;
  }
}

async function notifyRulesChanged(account: LiveAccount) {
  invalidateSettings(account.userId);
  const synced = await controlBackend('emote-rules-changed', account).then(
    () => true,
    () => false,
  );
  return json({ ok: true, synced });
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin())
    return json({ error: 'Origen no permitido.' }, 403);
  const access = await getLiveAccess();
  if (access.status !== 'active') return json({ error: 'Inicia sesión de nuevo.' }, 401);

  try {
    const form = await readForm(request);
    const action = form.get('action');
    if (action === 'initialize') {
      await ensureJarRuntime(access.account, request.signal);
      return json({ ok: true });
    }
    if (action === 'simulate') {
      await controlBackend('emote-simulate', access.account, undefined, request.signal);
      return json({ ok: true });
    }
    if (action === 'sync-start' || action === 'sync-stop') {
      return await setEmoteSync(action, form, access.account, request.signal);
    }
    const client = await createServerAuthClient(true);
    const userId = access.user.id;
    const path = String(form.get('path') ?? '');
    if (action === 'upload') {
      const clip = form.get('clip');
      if (!(clip instanceof File)) throw new SoundInputError('Selecciona un MP3.');
      await uploadSound(client, userId, clip);
      invalidateSettings(userId);
      return json({ ok: true });
    }
    if (action === 'listen')
      return json({ url: await previewAsset(client, userId, path) });
    if (action === 'remove-emotes') {
      const keys = readRemovableEmotes(form.getAll('emoteKey'));
      if (!keys) throw new SoundInputError('Selecciona los stickers que quieres quitar.');
      if (keys.length === 1) await removeEmote(client, keys[0]);
      else await removeEmotes(client, keys);
      return await notifyRulesChanged(access.account);
    }
    const key = readEmoteKey(form.get('creatorId'), form.get('emoteId'));
    if (!key) throw new SoundInputError('Selecciona un emote válido.');
    if (action === 'preview')
      return json({ url: await previewSoundRule(client, userId, key) });
    if (action === 'test') {
      await controlBackend('emote-test', access.account, undefined, request.signal, key);
      return json({ ok: true });
    }
    if (action === 'save') {
      await saveSoundRule(
        client,
        userId,
        key,
        {
          volume: readSetting(form.get('volume'), 100),
          cooldown: readSetting(form.get('cooldown'), 30),
          enabled: form.get('enabled') === 'on',
          ...(key.emoteId === 'demo' ? {} : readAudience(form)),
        },
        path,
      );
    } else if (action === 'delete') {
      await deleteSoundRule(client, userId, key);
    } else if (action === 'remove-emote') {
      await removeEmote(client, key);
    } else {
      return json({ error: 'Acción no disponible.' }, 404);
    }

    return await notifyRulesChanged(access.account);
  } catch (error) {
    return failure(error);
  }
}
