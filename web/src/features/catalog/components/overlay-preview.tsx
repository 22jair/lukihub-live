'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import styles from './overlay-preview.module.css';

interface PreviewField {
  label: string;
  maxLength?: number;
  choices?: readonly { label: string; value: string }[];
  getValue: () => string;
  onChange: (value: string) => void;
}

interface PreviewControls {
  actions: readonly { id: string; label: string }[];
  participants: readonly string[];
  fields: readonly PreviewField[];
  run: (action: string, participant: number) => Promise<boolean>;
  reset: () => void;
  resetLabel: string;
  subscribe: (setBusy: (busy: boolean) => void) => () => void;
}

interface OverlayPreviewProps {
  src: string;
  name: string;
  interactive?: boolean;
  configureFrame?: (frame: Window) => void;
}

export function OverlayPreview({
  src,
  name,
  interactive = false,
  configureFrame,
}: OverlayPreviewProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [controls, setControls] = useState<PreviewControls | null>(null);
  const [settled, setSettled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formVersion, setFormVersion] = useState(0);

  useEffect(() => controls?.subscribe(setBusy), [controls]);

  const readControls = useCallback(() => {
    try {
      const frame = frameRef.current?.contentWindow as
        | (Window & {
            OverlayPreviewControls?: PreviewControls;
          })
        | null
        | undefined;
      if (frame?.location.href === 'about:blank') return;
      if (frame) configureFrame?.(frame);
      const api = frame?.OverlayPreviewControls;
      setControls(api ? { ...api } : null);
    } catch {
      setControls(null);
    }
    setSettled(true);
  }, [configureFrame]);

  useEffect(() => {
    if (interactive && frameRef.current?.contentDocument?.readyState === 'complete') {
      readControls();
    }
  }, [interactive, src, readControls]);

  async function runEffect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!controls || busy) return;

    const values = new FormData(event.currentTarget);
    const action = String(values.get('effect') ?? '');
    const participant = Number(values.get('participant') ?? 0);
    setError('');

    try {
      controls.fields.forEach((field, index) => {
        field.onChange(String(values.get(`field-${index}`) ?? ''));
      });
      await controls.run(action, participant);
    } catch {
      setError('No pudimos reproducir el efecto. Inténtalo de nuevo.');
    }
  }

  function reset() {
    if (!controls || busy) return;
    controls.reset();
    setError('');
    setFormVersion((version) => version + 1);
  }

  return (
    <div className={styles.preview} data-interactive={interactive}>
      <div className={styles.stage}>
        <iframe
          ref={frameRef}
          title={`Vista previa de ${name}`}
          src={src}
          loading={interactive ? 'eager' : 'lazy'}
          onLoad={interactive ? readControls : undefined}
        />
      </div>
      {interactive && (
        <div className={styles.controls}>
          <h2>Probar en la vista previa</h2>
          {controls?.actions.length ? (
            <form key={formVersion} onSubmit={runEffect}>
              <fieldset disabled={busy}>
                <label>
                  Efecto
                  <select name="effect">
                    {controls.actions.map((action) => (
                      <option key={action.id} value={action.id}>
                        {action.label}
                      </option>
                    ))}
                  </select>
                </label>
                {controls.participants.length > 0 && (
                  <label>
                    Participante
                    <select name="participant">
                      {controls.participants.map((label, index) => (
                        <option key={index} value={index}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {controls.fields.map((field, index) => (
                  <label key={index}>
                    {field.label}
                    {field.choices ? (
                      <select name={`field-${index}`} defaultValue={field.getValue()}>
                        {field.choices.map((choice) => (
                          <option key={choice.value} value={choice.value}>
                            {choice.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        name={`field-${index}`}
                        defaultValue={field.getValue()}
                        maxLength={field.maxLength}
                      />
                    )}
                  </label>
                ))}
                <div className={styles.actions}>
                  <button className="primary-link" type="submit">
                    {busy ? 'Reproduciendo…' : 'Probar efecto'}
                  </button>
                  <button className="secondary-link" type="button" onClick={reset}>
                    {controls.resetLabel}
                  </button>
                </div>
              </fieldset>
              {error && <p role="alert">{error}</p>}
            </form>
          ) : (
            <p role="status">
              {settled
                ? 'Los controles de prueba no están disponibles.'
                : 'Cargando la vista previa…'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
