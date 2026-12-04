/* Los iconos locales se conservan para el simulador y como respaldo de imágenes. */
(() => {
  const root = new URL('img/', document.currentScript.src);
  window.JarGifts = Object.freeze(
    [
      { id: 'rose', label: 'Rosa de cristal', file: 'rosa.svg', radius: 6.5 },
      { id: 'heart', label: 'Corazón perlado', file: 'corazon.svg', radius: 6.5 },
      { id: 'star', label: 'Estrella dorada', file: 'estrella.svg', radius: 6.5 },
      { id: 'bear', label: 'Osito de invierno', file: 'osito.svg', radius: 6.5 },
      { id: 'gift', label: 'Regalito de Navidad', file: 'regalo.svg', radius: 6.5 },
      { id: 'crown', label: 'Corona champán', file: 'corona.svg', radius: 6.5 },
    ].map((gift) => Object.freeze({ ...gift, image: new URL(gift.file, root).href })),
  );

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
    if (!event || typeof event !== 'object') {
      return null;
    }

    const fallback = JarGifts.find((gift) => gift.id === 'gift');

    return {
      id: String(event.giftId ?? 'unknown'),
      label: String(event.name || 'Regalo').slice(0, 120),
      image: safeImageUrl(event.imageUrl) || fallback.image,
      fallbackImage: fallback.image,
      radius: fallback.radius,
    };
  }

  window.JarGiftCatalog = Object.freeze({ fromLiveEvent });
})();
