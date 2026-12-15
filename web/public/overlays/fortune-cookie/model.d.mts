export type CategoryId =
  'amor' | 'navidad' | 'humor' | 'suerte' | 'motivacion' | 'amistad';
export const categories: readonly { id: CategoryId; label: string; icon: string }[];

export interface FortuneGift {
  id: string;
  name: string;
}
export function parseFortuneGift(value: unknown): FortuneGift | null;
export interface FortuneSettings {
  theme: 'classic' | 'christmas';
  background: string;
  gift: FortuneGift | null;
  categories: readonly CategoryId[];
}
export const defaultFortuneSettings: Readonly<FortuneSettings>;
export function parseFortuneSettings(value: unknown): FortuneSettings | null;

export function fortuneCardBackground(background: string): string | undefined;
