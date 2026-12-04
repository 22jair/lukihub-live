import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'LukiHub Live · Overlays y sonidos para tu directo',
    template: '%s · LukiHub Live',
  },
  description:
    'Overlays y sonidos que reaccionan a los regalos y stickers de tu TikTok LIVE.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
