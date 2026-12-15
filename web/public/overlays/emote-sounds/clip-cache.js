// Clips are private to this source document and fetched only on first playback.
export function createClipCache(loadBlob, urls = URL) {
  const clips = new Map();
  const pending = new Map();
  let generation = 0;
  function clear() {
    generation++;
    for (const entry of pending.values()) entry.controller.abort();
    pending.clear();
    for (const url of clips.values()) urls.revokeObjectURL(url);
    clips.clear();
  }
  async function load(path, controller) {
    const version = generation;
    const blob = await loadBlob(path, controller.signal);
    if (controller.signal.aborted || version !== generation)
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

  async function resolve(path, signal) {
    if (signal.aborted) throw new DOMException('Clip cancelado', 'AbortError');
    const cached = clips.get(path);
    if (cached) {
      clips.delete(path);
      clips.set(path, cached);
      return cached;
    }
    let entry = pending.get(path);
    if (!entry) {
      entry = { controller: new AbortController(), consumers: 0 };
      entry.promise = load(path, entry.controller).finally(() => {
        if (pending.get(path) === entry) pending.delete(path);
      });
      pending.set(path, entry);
    }
    entry.consumers++;
    let abort;
    try {
      return await new Promise((resolve, reject) => {
        abort = () => reject(new DOMException('Clip cancelado', 'AbortError'));
        signal.addEventListener('abort', abort, { once: true });
        entry.promise.then(resolve, reject);
      });
    } finally {
      signal.removeEventListener('abort', abort);
      entry.consumers--;
      // Cancelar un canal no interrumpe la descarga que necesita el otro.
      if (!entry.consumers && pending.get(path) === entry) {
        pending.delete(path);
        entry.controller.abort();
      }
    }
  }
  return { resolve, clear };
}
