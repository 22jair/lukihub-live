export interface SaveLiveSettingsState {
  status: 'idle' | 'saved' | 'error';
  message: string;
  username?: string;
}

export const initialSaveState: SaveLiveSettingsState = { status: 'idle', message: '' };

// El mismo formato que acepta el backend. Vacio permite quitar el usuario guardado.
export function normalizeTikTokUsername(value: unknown): string | null {
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (trimmed === '') return '';

  const username = trimmed.replace(/^@/, '');
  return /^[a-zA-Z0-9_.]{1,32}$/.test(username) ? username : null;
}
