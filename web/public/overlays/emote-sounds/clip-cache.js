// Clips are private to this source document and fetched only on first playback.
export function createClipCache(loadBlob, urls = URL) {
  const clips = new Map();
  let generation = 0;
  function clear() {
    generation++;
    for (const url of clips.values()) urls.revokeObjectURL(url);
    clips.clear();
  }
  async function resolve(path, signal) {
    const cached = clips.get(path);
    if (cached) {
      clips.delete(path);
      clips.set(path, cached);
      return cached;
    }
    const version = generation;
    const blob = await loadBlob(path, signal);
    if (signal.aborted || version !== generation)
      throw new DOMException('Clip cancelado', 'AbortError');
    if (blob.size > 2 * 1024 * 1024) throw new Error('Clip demasiado grande.');
    if (clips.size === 4) {
      const [oldest, url] = clips.entries().next().value;
      urls.revokeObjectURL(url);
      clips.delete(oldest);
    }
    const url = urls.createObjectURL(blob);
    clips.set(path, url);
    return url;
  }
  return { resolve, clear };
}
