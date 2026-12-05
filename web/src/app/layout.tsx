import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Toaster } from 'sonner';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'LukiHub Live · Tu estudio para crear en vivo',
    template: '%s · LukiHub Live',
  },
  description:
    'Personaliza tus transmisiones y crea nuevas formas de interactuar con tu comunidad.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body>
        {children}
        <Toaster
          position="top-right"
          duration={6000}
          richColors
          closeButton
          containerAriaLabel="Notificaciones"
          toastOptions={{ closeButtonAriaLabel: 'Cerrar notificación' }}
        />
      </body>
    </html>
  );
}
