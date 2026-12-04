'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { OverlayResolutionGuide } from '../../components/overlay-resolution-guide';
import { modTree } from '../catalog/overlays';
import { OverlaySource } from '../studio/overlay-source';
import { TREE_ROW_LIMITS, parseTreeSettings } from './model';
import type { TreeBall, TreeSettings } from './model';
import { prepareTreePhoto } from './prepare-photo';
import { TreePreview } from './tree-preview';
import { BallFields } from './ball-fields';
import styles from './tree-editor.module.css';

interface TreeEditorProps {
  settings: TreeSettings;
  photoUrls: Record<string, string>;
  sourceUrl: string;
}

interface DraftPhoto {
  blob: Blob;
  url: string;
}

export function TreeEditor({ settings, photoUrls, sourceUrl }: TreeEditorProps) {
  const [draft, setDraft] = useState(settings);
  const [savedUrls, setSavedUrls] = useState(photoUrls);
  const [photos, setPhotos] = useState<Record<string, DraftPhoto>>({});
  const [busy, setBusy] = useState<'save' | 'photo' | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const photoObjects = useRef(new Map<string, string>());
  const operation = useRef<AbortController | null>(null);

  useEffect(() => {
    const urls = photoObjects.current;
    return () => {
      operation.current?.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function imageFor(ball: TreeBall) {
    return photos[ball.id]?.url ?? (ball.photo ? savedUrls[ball.photo] : undefined);
  }

  const preview = {
    ...draft,
    rows: draft.rows.map((row) =>
      row.map((ball) => ({ ...ball, photo: imageFor(ball) ?? null })),
    ),
  };

  function editRow(index: number, update: (row: TreeBall[]) => TreeBall[]) {
    setDraft((current) => ({
      ...current,
      rows: current.rows.map((row, rowIndex) => (index === rowIndex ? update(row) : row)),
    }));
    setMessage(undefined);
  }

  function forgetPhoto(id: string) {
    const url = photoObjects.current.get(id);
    if (!url) return;
    URL.revokeObjectURL(url);
    photoObjects.current.delete(id);
    setPhotos((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  async function pickPhoto(id: string, file: File) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy('photo');
    setMessage(undefined);
    try {
      const blob = await prepareTreePhoto(file);
      if (controller.signal.aborted) return;
      forgetPhoto(id);
      const url = URL.createObjectURL(blob);
      photoObjects.current.set(id, url);
      setPhotos((current) => ({ ...current, [id]: { blob, url } }));
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage({
          error: true,
          text: error instanceof Error ? error.message : 'No se pudo preparar la foto.',
        });
      }
    } finally {
      if (!controller.signal.aborted) {
        operation.current = null;
        setBusy(null);
      }
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy('save');
    setMessage(undefined);

    const form = new FormData();
    form.set('settings', JSON.stringify(draft));
    for (const [id, { blob }] of Object.entries(photos)) {
      form.set(`photo-${id}`, blob, 'avatar.webp');
    }

    try {
      const response = await fetch('/api/tree-settings', {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar el árbol.');
      const saved = parseTreeSettings(result.settings);
      if (!saved)
        throw new Error(
          'No pudimos confirmar el guardado. Recarga antes de volver a editar.',
        );
      setDraft(saved);
      setSavedUrls(result.photoUrls);
      setPhotos({});
      photoObjects.current.forEach((url) => URL.revokeObjectURL(url));
      photoObjects.current.clear();
      setMessage({
        error: false,
        text: 'Árbol guardado. Recarga la fuente en tu programa de transmisión para aplicar los cambios.',
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        setMessage({
          error: true,
          text: error instanceof Error ? error.message : 'No se pudo guardar el árbol.',
        });
      }
    } finally {
      if (!controller.signal.aborted) {
        operation.current = null;
        setBusy(null);
      }
    }
  }

  return (
    <div className={styles.editor}>
      <div className={styles.previewColumn}>
        <TreePreview settings={preview} src={modTree.source + '?custom=1&preview=1'} />
        <section className={styles.source} aria-label="Fuente del árbol">
          <OverlaySource url={sourceUrl} openLabel="Abrir mi árbol" privateLink />
          <OverlayResolutionGuide size={modTree.size} />
        </section>
      </div>
      <form className={styles.form} onSubmit={save}>
        <fieldset disabled={busy !== null} className={styles.palette}>
          <legend>Colores</legend>
          <label>
            Árbol
            <input
              type="color"
              value={draft.treeColor}
              onChange={(event) => {
                setDraft({ ...draft, treeColor: event.currentTarget.value });
                setMessage(undefined);
              }}
            />
          </label>
          <label>
            Estrella
            <input
              type="color"
              value={draft.starColor}
              onChange={(event) => {
                setDraft({ ...draft, starColor: event.currentTarget.value });
                setMessage(undefined);
              }}
            />
          </label>
        </fieldset>
        <p className={styles.hint}>
          Elige fotos JPG, PNG o WebP de hasta 10 MB. Se recortan al centro y se reducen
          automáticamente.
        </p>
        {draft.rows.map((row, rowIndex) => (
          <fieldset key={rowIndex} className={styles.row} disabled={busy !== null}>
            <legend>
              Fila {rowIndex + 1} · {row.length} de {TREE_ROW_LIMITS[rowIndex]}
            </legend>
            {row.map((ball, position) => (
              <BallFields
                key={ball.id}
                ball={ball}
                position={position}
                count={row.length}
                image={imageFor(ball)}
                rename={(name) =>
                  editRow(rowIndex, (current) =>
                    current.map((item) =>
                      item.id === ball.id ? { ...item, name } : item,
                    ),
                  )
                }
                pickPhoto={(file) => void pickPhoto(ball.id, file)}
                clearPhoto={() => {
                  forgetPhoto(ball.id);
                  editRow(rowIndex, (current) =>
                    current.map((item) =>
                      item.id === ball.id ? { ...item, photo: null } : item,
                    ),
                  );
                }}
                move={(offset) =>
                  editRow(rowIndex, (current) => {
                    const next = [...current];
                    const other = position + offset;
                    [next[position], next[other]] = [next[other], next[position]];
                    return next;
                  })
                }
                remove={() => {
                  forgetPhoto(ball.id);
                  editRow(rowIndex, (current) =>
                    current.filter((item) => item.id !== ball.id),
                  );
                }}
              />
            ))}
            {row.length < TREE_ROW_LIMITS[rowIndex] && (
              <button
                className="secondary-link"
                type="button"
                onClick={() =>
                  editRow(rowIndex, (current) => [
                    ...current,
                    { id: crypto.randomUUID(), name: '', photo: null },
                  ])
                }
              >
                Agregar bola
              </button>
            )}
          </fieldset>
        ))}
        <div className={styles.save}>
          <button className="primary-link" type="submit" disabled={busy !== null}>
            {busy === 'save'
              ? 'Guardando…'
              : busy === 'photo'
                ? 'Preparando foto…'
                : 'Guardar árbol'}
          </button>
          {message && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
        </div>
      </form>
    </div>
  );
}
