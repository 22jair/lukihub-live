import {
  MAX_ORIGINAL_PHOTO_BYTES,
  MAX_TREE_PHOTO_BYTES,
  TREE_PHOTO_SIZE,
  TREE_PHOTO_TYPES,
} from './model';

export async function prepareTreePhoto(file: File): Promise<Blob> {
  if (
    !/\.(jpe?g|png|webp)$/i.test(file.name) ||
    (file.type && !TREE_PHOTO_TYPES.includes(file.type))
  ) {
    throw new Error('Selecciona una foto JPG, PNG o WebP.');
  }
  if (file.size > MAX_ORIGINAL_PHOTO_BYTES) {
    throw new Error('Selecciona una foto de hasta 10 MB.');
  }

  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png =
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const webp =
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  if (!jpeg && !png && !webp) throw new Error('Selecciona una foto JPG, PNG o WebP.');

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('No pudimos abrir la foto.');
  });
  try {
    const canvas = document.createElement('canvas');
    const side = Math.min(bitmap.width, bitmap.height);
    canvas.width = canvas.height = Math.min(TREE_PHOTO_SIZE, side);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Tu navegador no pudo preparar la foto.');
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    for (const quality of [0.88, 0.72, 0.55]) {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/webp', quality),
      );
      if (blob && blob.size <= MAX_TREE_PHOTO_BYTES) return blob;
    }
    throw new Error('No pudimos reducir esa foto. Prueba otra imagen.');
  } finally {
    bitmap.close();
  }
}
