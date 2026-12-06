(() => {
  const fallbackImage = new URL('img/regalo.svg', document.currentScript.src).href;

  function safeImageUrl(value) {
    if (typeof value !== 'string' || value.length > 4096) {
      return null;
    }

    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        return url.href;
      }
    } catch {
      // La caída y su cantidad no dependen de que la imagen esté disponible.
    }

    return null;
  }

  function fromLiveEvent(event) {
    return {
      id: String(event.giftId ?? 'unknown'),
      label: String(event.name || 'Regalo').slice(0, 120),
      image: safeImageUrl(event.imageUrl) || fallbackImage,
      fallbackImage,
      radius: 6.5,
    };
  }

  window.JarGiftCatalog = Object.freeze({ fromLiveEvent });
})();
