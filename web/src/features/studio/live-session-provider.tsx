'use client';

import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { useLiveSession } from '../live/use-live-session';

const LiveSessionContext = createContext<ReturnType<typeof useLiveSession> | null>(null);

export function StudioLiveSession({ children }: { children: ReactNode }) {
  const live = useLiveSession();
  return (
    <LiveSessionContext.Provider value={live}>{children}</LiveSessionContext.Provider>
  );
}

export function useStudioLive() {
  const live = useContext(LiveSessionContext);
  if (!live) throw new Error('Falta la sesión del estudio.');
  return live;
}
