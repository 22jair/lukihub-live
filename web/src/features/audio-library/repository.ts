import 'server-only';
import { randomUUID } from 'node:crypto';
import type { createServerAuthClient } from '../auth/server';
import { AUDIO_BUCKET, MAX_AUDIO_BYTES, SoundInputError } from './model';
import type { AudioAsset } from './model';

type Client = Awaited<ReturnType<typeof createServerAuthClient>>;

export async function getAudioAssets(
  client: Client,
  userId: string,
): Promise<AudioAsset[]> {
  const { data, error } = await client
    .from('live_audio_assets')
    .select('audio_path,file_name')
    .eq('user_id', userId)
    .order('file_name')
    .order('audio_path');
  if (error) throw error;
  return data.map((row) => ({ path: row.audio_path, fileName: row.file_name }));
}

async function validateMp3(file: File) {
  if (file.size > MAX_AUDIO_BYTES || !file.name.toLowerCase().endsWith('.mp3'))
    throw new SoundInputError('Selecciona un MP3 de hasta 2 MB.');
  const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer());
  const hasTag = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const hasFrame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  if (bytes.length < 3 || (!hasTag && !hasFrame))
    throw new SoundInputError('El archivo no parece un MP3.');
}

export async function uploadSound(client: Client, userId: string, file: File) {
  await validateMp3(file);
  const path = `${userId}/${randomUUID()}.mp3`;
  const bucket = client.storage.from(AUDIO_BUCKET);
  const { error: uploadError } = await bucket.upload(
    path,
    file.slice(0, file.size, 'audio/mpeg'),
  );
  if (uploadError) throw uploadError;
  const { error } = await client.from('live_audio_assets').insert({
    user_id: userId,
    audio_path: path,
    file_name: file.name.slice(0, 128),
  });
  if (error) {
    // A lost response may still have saved the asset; only clean up definite rejections.
    if (/^[0-9A-Z]{5}$/.test(error.code)) await bucket.remove([path]);
    throw error;
  }
}

export async function previewAsset(client: Client, userId: string, path: string) {
  if (!path.startsWith(userId + '/'))
    throw new SoundInputError('Selecciona un audio de tu biblioteca.');
  const signed = await client.storage.from(AUDIO_BUCKET).createSignedUrl(path, 45);
  if (signed.error) throw signed.error;
  return signed.data.signedUrl;
}
