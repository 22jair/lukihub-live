import type { ReactNode } from 'react';
import { AudioWorkspace } from '../../../features/audio/audio-workspace';

export default function AudioLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AudioWorkspace />
      {children}
    </>
  );
}
