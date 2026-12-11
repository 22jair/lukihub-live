export type CategoryId =
  'amor' | 'navidad' | 'humor' | 'suerte' | 'motivacion' | 'amistad';
export const categories: readonly { id: CategoryId; label: string; icon: string }[];
