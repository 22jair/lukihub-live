import { MAX_AUDIO_BYTES, SoundInputError } from './model';

export async function readAudioForm(request: Request) {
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
      if (size > MAX_AUDIO_BYTES + 8_192) {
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
