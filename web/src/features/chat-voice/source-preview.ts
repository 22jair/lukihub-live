import 'server-only';
import { randomUUID } from 'node:crypto';

type Preview = { session: string; audio: Blob; expires: number };
const shared = globalThis as typeof globalThis & {
  lukihubChatVoicePreviews?: Map<string, Preview>;
};
const previews = (shared.lukihubChatVoicePreviews ??= new Map());

export function storeSourcePreview(session: string, audio: Blob) {
  const now = Date.now();
  for (const [id, preview] of previews) {
    if (preview.expires <= now) previews.delete(id);
  }
  if (previews.size >= 32 || audio.size > 1024 * 1024 || !audio.size) return null;
  const id = randomUUID();
  previews.set(id, { session, audio, expires: now + 30_000 });
  return id;
}

export function takeSourcePreview(session: string, id: string) {
  const preview = previews.get(id);
  if (!preview || preview.session !== session) return null;
  previews.delete(id);
  return preview.expires > Date.now() ? preview.audio : null;
}

export function discardSourcePreview(id: string) {
  previews.delete(id);
}
