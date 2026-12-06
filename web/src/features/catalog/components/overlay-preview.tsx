'use client';

import { useCallback, useEffect, useRef } from 'react';
import styles from './overlay-preview.module.css';

interface OverlayPreviewProps {
  src: string;
  name: string;
  large?: boolean;
  configureFrame?: (frame: Window) => void;
}

export function OverlayPreview({
  src,
  name,
  large,
  configureFrame,
}: OverlayPreviewProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const largePreview = Boolean(large || configureFrame);

  const configure = useCallback(() => {
    const frame = frameRef.current?.contentWindow;
    if (!frame) return;
    try {
      if (frame.location.href !== 'about:blank') configureFrame?.(frame);
    } catch {
      // Si el iframe no está accesible, conserva su vista inicial.
    }
  }, [configureFrame]);

  useEffect(() => {
    if (configureFrame && frameRef.current?.contentDocument?.readyState === 'complete') {
      configure();
    }
  }, [configure, configureFrame, src]);

  return (
    <div className={styles.preview} data-large-preview={largePreview}>
      <div className={styles.stage}>
        <iframe
          ref={frameRef}
          title={`Vista previa de ${name}`}
          src={src}
          loading={largePreview ? 'eager' : 'lazy'}
          onLoad={configureFrame ? configure : undefined}
        />
      </div>
    </div>
  );
}
