import 'server-only';
import sharp from 'sharp';
import { MAX_TREE_PHOTO_BYTES, TREE_PHOTO_SIZE } from './model';

export class TreeInputError extends Error {}

export async function optimizeTreePhoto(input: Buffer) {
  if (input.length === 0 || input.length > MAX_TREE_PHOTO_BYTES) {
    throw new TreeInputError('La foto preparada supera el tamaño permitido.');
  }

  const image = sharp(input, { limitInputPixels: 25_000_000, failOn: 'error' });
  try {
    const { format } = await image.metadata();
    if (format !== 'jpeg' && format !== 'png' && format !== 'webp') {
      throw new TreeInputError('Usa una imagen JPG, PNG o WebP.');
    }
    const resized = image
      .rotate()
      .resize(TREE_PHOTO_SIZE, TREE_PHOTO_SIZE, {
        fit: 'cover',
        withoutEnlargement: true,
      });
    for (const quality of [82, 65, 50]) {
      const imageBytes = await resized
        .clone()
        .webp({ quality, alphaQuality: quality })
        .toBuffer();
      if (imageBytes.length <= MAX_TREE_PHOTO_BYTES) return imageBytes;
    }
    throw new TreeInputError('No pudimos reducir esa foto. Prueba otra imagen.');
  } catch (error) {
    if (error instanceof TreeInputError) throw error;
    throw new TreeInputError(
      'No pudimos leer esa foto. Prueba con otra imagen JPG, PNG o WebP.',
    );
  }
}
