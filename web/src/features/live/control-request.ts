export async function readControlBody(
  request: Request,
): Promise<Record<string, unknown>> {
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    throw new Error('Formato de solicitud inválido.');
  const reader = request.body?.getReader();
  if (!reader) return {};
  const decoder = new TextDecoder();
  let text = '',
    size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1024) {
        await reader.cancel();
        throw new Error('Solicitud demasiado grande.');
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  const result: unknown = JSON.parse(text || '{}');
  if (!result || typeof result !== 'object' || Array.isArray(result))
    throw new Error('Solicitud inválida.');
  return result as Record<string, unknown>;
}
