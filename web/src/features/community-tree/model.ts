export const TREE_ROW_LIMITS = [2, 3, 4, 4] as const;
export const TREE_NAME_LIMIT = 24;
export const DEFAULT_TREE_PHOTO = '/overlays/arbol-navideno/img/default-profile.webp';
export const TREE_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_ORIGINAL_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_TREE_PHOTO_BYTES = 64 * 1024;
export const TREE_PHOTO_SIZE = 256;

export interface TreeBall {
  id: string;
  name: string;
  photo: string | null;
}

export interface TreeSettings {
  treeColor: string;
  starColor: string;
  rows: TreeBall[][];
}

export const initialTreeSettings: TreeSettings = {
  treeColor: '#dca9c1',
  starColor: '#f6dfb6',
  rows: [2, 3, 3, 4].map((count, row) =>
    Array.from({ length: count }, (_, ball) => ({
      id: `00000000-0000-4000-8000-0000000000${row + 1}${ball + 1}`,
      name: '',
      photo: null,
    })),
  ),
};

const hexColor = /^#[0-9a-f]{6}$/i;
const ballId = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const photoPath = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\/[0-9a-f]{64}\.webp$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseTreeSettings(input: unknown, ownerId?: string): TreeSettings | null {
  if (!isRecord(input)) return null;
  const { treeColor, starColor, rows } = input;
  if (
    typeof treeColor !== 'string' ||
    !hexColor.test(treeColor) ||
    typeof starColor !== 'string' ||
    !hexColor.test(starColor) ||
    !Array.isArray(rows) ||
    rows.length !== TREE_ROW_LIMITS.length
  )
    return null;

  const parsedRows: TreeBall[][] = [];
  const seen = new Set<string>();
  for (const [rowIndex, row] of rows.entries()) {
    if (!Array.isArray(row) || row.length > TREE_ROW_LIMITS[rowIndex]) return null;
    const balls: TreeBall[] = [];
    for (const ball of row) {
      if (!isRecord(ball)) return null;
      const { id, name, photo } = ball;
      if (
        typeof id !== 'string' ||
        !ballId.test(id) ||
        seen.has(id) ||
        typeof name !== 'string' ||
        name.length > TREE_NAME_LIMIT ||
        (photo !== null &&
          (typeof photo !== 'string' ||
            !photoPath.test(photo) ||
            (ownerId !== undefined && !photo.startsWith(ownerId + '/'))))
      )
        return null;
      seen.add(id);
      balls.push({ id, name: name.trim(), photo });
    }
    parsedRows.push(balls);
  }
  return { treeColor, starColor, rows: parsedRows };
}

export function withTreePhotoUrls(settings: TreeSettings, urls: Record<string, string>) {
  return {
    ...settings,
    rows: settings.rows.map((row) =>
      row.map((ball) => ({
        ...ball,
        photo: ball.photo ? (urls[ball.photo] ?? null) : null,
      })),
    ),
  };
}
