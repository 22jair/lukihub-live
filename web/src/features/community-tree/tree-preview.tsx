'use client';

import { useCallback } from 'react';
import { OverlayPreview } from '../catalog/components/overlay-preview';
import type { TreeSettings } from './model';

type TreeWindow = Window & {
  ModTree?: { applySettings: (settings: TreeSettings) => boolean };
};

export function TreePreview({ settings, src }: { settings: TreeSettings; src: string }) {
  const configureFrame = useCallback(
    (frame: Window) => {
      (frame as TreeWindow).ModTree?.applySettings(settings);
    },
    [settings],
  );

  return (
    <OverlayPreview
      name="tu árbol"
      src={src}
      interactive
      collapseControls
      configureFrame={configureFrame}
    />
  );
}
