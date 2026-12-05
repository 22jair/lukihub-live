import { createHash } from 'node:crypto';
import { getAppOrigin } from '../../../features/auth/config';
import { createServerAuthClient } from '../../../features/auth/server';
import { getLiveAccess } from '../../../features/live/lifecycle';
import {
  MAX_TREE_PHOTO_BYTES,
  STAR_PHOTO_SLOT,
  TREE_ROW_LIMITS,
  parseTreeSettings,
  treePhotoPaths,
} from '../../../features/community-tree/model';
import {
  optimizeTreePhoto,
  TreeInputError,
} from '../../../features/community-tree/photo-processing';
import {
  getSavedTree,
  saveTreeSettings,
  signTreePhotos,
  TREE_PHOTO_BUCKET,
} from '../../../features/community-tree/repository';

const maxRequestBytes =
  TREE_ROW_LIMITS.reduce((sum, max) => sum + max, 1) * MAX_TREE_PHOTO_BYTES + 32_768;

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

async function readTreeForm(request: Request) {
  const contentType = request.headers.get('content-type');
  if (!request.body || !contentType?.startsWith('multipart/form-data;')) {
    throw new TreeInputError('No se recibió la configuración del árbol.');
  }
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxRequestBytes) {
        await reader.cancel();
        throw new TreeInputError('El conjunto de fotos supera el tamaño permitido.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return new Response(new Uint8Array(Buffer.concat(chunks)), {
    headers: { 'Content-Type': contentType },
  })
    .formData()
    .catch(() => {
      throw new TreeInputError('No se pudo leer el formulario.');
    });
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== getAppOrigin())
    return json({ error: 'Origen no permitido.' }, 403);
  const access = await getLiveAccess();
  if (access.status !== 'active')
    return json({ error: 'Inicia sesión para guardar el árbol.' }, 401);

  try {
    const form = await readTreeForm(request);
    const userId = access.user.id;
    let settings;
    try {
      settings = parseTreeSettings(JSON.parse(String(form.get('settings'))), userId);
    } catch {
      throw new TreeInputError('La configuración del árbol no es válida.');
    }
    if (!settings)
      throw new TreeInputError(
        'Revisa los colores, los nombres y el límite de cada fila.',
      );

    const client = await createServerAuthClient(true);
    const saved = await getSavedTree(client, userId);
    const savedPhotos = new Set(treePhotoPaths(saved));
    const assets = new Map<string, Buffer>();
    const star = { id: STAR_PHOTO_SLOT, photo: settings.starPhoto };
    for (const slot of [star, ...settings.rows.flat()]) {
      if (slot.photo !== null && !savedPhotos.has(slot.photo)) {
        throw new TreeInputError('Vuelve a seleccionar la foto que quieres usar.');
      }
      const file = form.get(`photo-${slot.id}`);
      if (file === null) continue;
      if (!(file instanceof File) || file.size > MAX_TREE_PHOTO_BYTES) {
        throw new TreeInputError('La foto preparada supera el tamaño permitido.');
      }
      const image = await optimizeTreePhoto(Buffer.from(await file.arrayBuffer()));
      const digest = createHash('sha256').update(image).digest('hex');
      slot.photo = `${userId}/${digest}.webp`;
      if (!savedPhotos.has(slot.photo)) assets.set(slot.photo, image);
    }
    settings.starPhoto = star.photo;

    const bucket = client.storage.from(TREE_PHOTO_BUCKET);
    for (const [path, image] of assets) {
      const result = await bucket.upload(path, image, {
        contentType: 'image/webp',
        upsert: true,
      });
      if (result.error) throw result.error;
    }
    const photoUrls = await signTreePhotos(client, settings);
    if (treePhotoPaths(settings).some((photo) => !photoUrls[photo])) {
      throw new Error('No se pudo preparar una de las fotos.');
    }
    await saveTreeSettings(client, userId, settings);
    return json({ settings, photoUrls });
  } catch (error) {
    return error instanceof TreeInputError
      ? json({ error: error.message }, 400)
      : json({ error: 'No pudimos guardar el árbol. Vuelve a intentarlo.' }, 503);
  }
}
