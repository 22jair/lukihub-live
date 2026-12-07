const BETA_EMAILS = new Set([
  'arimele230702@gmail.com',
  'giftwalllive@gmail.com',
  'main.lukihub@gmail.com',
  '22jair27@gmail.com',
]);

export function hasBetaAccess(email: string | null | undefined): boolean {
  return BETA_EMAILS.has(email?.trim().toLowerCase() ?? '');
}
