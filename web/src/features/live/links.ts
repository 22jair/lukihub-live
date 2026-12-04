import { GIFT_JAR_ROUTE } from '../catalog/overlays';
import type { BrowserSession } from './protocol';

export interface JarLink {
  id: string;
  key: string;
  session: BrowserSession | null;
}

export function isLinkId(value: unknown): value is string {
  return (
    typeof value === 'string' && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
  );
}

export function isLinkKey(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

export function createPermanentJarUrl(link: Pick<JarLink, 'id' | 'key'>, origin: string) {
  const url = new URL(GIFT_JAR_ROUTE, origin);
  url.searchParams.set('overlay', link.id);
  url.searchParams.set('key', link.key);
  return url.href;
}
