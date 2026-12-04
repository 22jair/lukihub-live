import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SiteFooter } from '../components/site-footer';
import { SiteHeader } from '../components/site-header';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'LukiHub Live · Overlays para tu comunidad',
    template: '%s · LukiHub Live',
  },
  description:
    'Un árbol para tu comunidad y una jarra de regalos para tus transmisiones en vivo.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
