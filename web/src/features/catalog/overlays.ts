export interface Overlay {
  readonly id: string;
  readonly name: string;
  readonly category: string;
  readonly description: string;
  readonly features: readonly string[];
  readonly size: { readonly width: number; readonly height: number };
  readonly studioName: string;
  readonly studioPath: string;
  readonly source: string | null;
  readonly preview: string;
}

export const GIFT_JAR_ROUTE = '/overlays/bombonera-navidad/index.html?demo=0&live=1';
export const MOD_TREE_SIZE = { width: 360, height: 590 } as const;
export const GIFT_JAR_SIZE = { width: 420, height: 680 } as const;

export const modTree = {
  id: 'mod-tree',
  name: 'El árbol de los mods',
  category: 'Navidad',
  description: 'Un árbol perlado listo para llenar con las fotos de tu comunidad.',
  features: ['Fondo transparente', 'Fotos y colores personalizables'],
  size: MOD_TREE_SIZE,
  studioName: 'Árbol de la comunidad',
  studioPath: '/panel/overlays/arbol',
  source: '/overlays/arbol-navideno/index.html',
  preview: '/overlays/arbol-navideno/index.html',
} as const satisfies Overlay;

export const giftJar = {
  id: 'gift-jar',
  name: 'La bombonera de Navidad',
  category: 'Navidad',
  description:
    'Cristal rosa sin tapa, regalos de tamaño fijo y rebose que se acumula en el piso.',
  features: ['Fondo transparente', 'Física de regalos', 'Imágenes de TikTok'],
  size: GIFT_JAR_SIZE,
  studioName: 'Jarra de regalos',
  studioPath: '/panel/overlays/jarra',
  source: null,
  preview: '/overlays/bombonera-navidad/index.html',
} as const satisfies Overlay;

export const fortuneCookie = {
  id: 'fortune-cookie',
  name: 'La galleta de la suerte',
  category: 'Juegos',
  description:
    'Prueba una galletita que revela una pequeña predicción con un regalo de muestra.',
  features: ['Demo interactiva', '180 predicciones', '6 categorías'],
  size: { width: 360, height: 400 },
  studioName: 'Galleta de la suerte',
  studioPath: '/panel/overlays/galleta',
  source: null,
  preview: '/overlays/fortune-cookie/index.html',
} as const satisfies Overlay;

export const overlays = [modTree, giftJar, fortuneCookie] as const;
