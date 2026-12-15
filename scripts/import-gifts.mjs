import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, rename, access } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../', import.meta.url));

export function prepareGifts(input) {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error('El archivo debe contener una lista de regalos.');
  }

  const ids = new Set();
  return input.map((entry) => {
    const id = String(entry.id ?? '');
    if (!/^\d+$/.test(id) || ids.has(id)) {
      throw new Error(`ID inválido o duplicado: ${id}`);
    }
    ids.add(id);

    if (
      typeof entry.giftName !== 'string' ||
      !entry.giftName.trim() ||
      !Number.isSafeInteger(entry.diamondCount) ||
      entry.diamondCount < 0 ||
      typeof entry.isGlobalGift !== 'boolean' ||
      !Array.isArray(entry.regions) ||
      entry.regions.some(
        (region) => typeof region !== 'string' || !/^[A-Z]{2}$/.test(region),
      )
    ) {
      throw new Error(`Datos inválidos para el regalo ${id}.`);
    }

    const imageUrl = new URL(entry.pictureUrl);
    if (imageUrl.protocol !== 'https:') {
      throw new Error(`La imagen del regalo ${id} debe usar HTTPS.`);
    }
    const imageKey = createHash('sha256').update(imageUrl.href).digest('hex');
    return {
      gift: {
        id,
        name: entry.giftName.trim(),
        coins: entry.diamondCount,
        image: `/gifts/${imageKey}.webp`,
        global: entry.isGlobalGift,
        regions: [...new Set(entry.regions)].sort(),
      },
      imageUrl: imageUrl.href,
    };
  });
}

async function downloadImage(url, destination) {
  try {
    await access(destination);
    // Reuse only files that Sharp can actually decode.
    await sharp(destination).metadata();
    return;
  } catch {
    // A partial import can be resumed without downloading its completed images.
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      const image = await sharp(bytes).webp({ quality: 90 }).toBuffer();
      await writeFile(`${destination}.tmp`, image);
      await rename(`${destination}.tmp`, destination);
      return;
    } catch (error) {
      if (attempt === 2) throw new Error(`No se pudo importar ${url}`, { cause: error });
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
}

async function importGifts(inputPath) {
  if (!inputPath) throw new Error('Uso: node scripts/import-gifts.mjs <archivo.json>');
  const prepared = prepareGifts(JSON.parse(await readFile(inputPath, 'utf8')));
  const imageDirectory = path.join(root, 'web/public/gifts');
  const dataDirectory = path.join(root, 'web/src/features/gifts/data');
  await mkdir(imageDirectory, { recursive: true });
  await mkdir(dataDirectory, { recursive: true });

  const images = [
    ...new Map(prepared.map((entry) => [entry.gift.image, entry])).values(),
  ];
  let next = 0;
  let completed = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < images.length) {
        const { gift, imageUrl } = images[next++];
        await downloadImage(
          imageUrl,
          path.join(imageDirectory, path.basename(gift.image)),
        );
        completed++;
        if (completed % 100 === 0 || completed === images.length) {
          console.log(`Imágenes importadas: ${completed}/${images.length}`);
        }
      }
    }),
  );

  // Publish the list only after every image is available on our own origin.
  const catalog = {
    importedAt: new Date().toISOString(),
    gifts: prepared
      .map(({ gift }) => gift)
      .sort((a, b) => a.coins - b.coins || Number(a.id) - Number(b.id)),
  };
  const destination = path.join(dataDirectory, 'catalog.json');
  await writeFile(`${destination}.tmp`, JSON.stringify(catalog) + '\n');
  await rename(`${destination}.tmp`, destination);
  console.log(
    `Catálogo local listo: ${catalog.gifts.length} regalos, ${images.length} imágenes.`,
  );
}

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  await importGifts(process.argv[2]);
}
