import type { Metadata } from 'next';
import { FortuneDemo } from '../../../../features/fortune-cookie/fortune-demo';

export const metadata: Metadata = { title: 'Galleta de la suerte' };

export default function FortuneCookiePage() {
  return <FortuneDemo />;
}
