'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'sonner';
import { OverlayResolutionGuide } from '../../components/overlay-resolution-guide';
import { modTree } from '../catalog/overlays';
import { OverlaySource } from '../studio/overlay-source';
import { STAR_PHOTO_SLOT, TREE_ROW_LIMITS, parseTreeSettings } from './model';
import type { TreeBall, TreeSettings } from './model';
import { prepareTreePhoto } from './prepare-photo';
import { TreePreview } from './tree-preview';
import { BallFields, TreeAvatar } from './ball-fields';
import { TreePhotoFields } from './tree-photo-fields';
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

const treeToast = 'community-tree';

export function TreeEditor({ settings, photoUrls, sourceUrl }: TreeEditorProps) {
  const [draft, setDraft] = useState(settings);
  const [savedUrls, setSavedUrls] = useState(photoUrls);
  const [photos, setPhotos] = useState<Record<string, DraftPhoto>>({});
  const [selectedBallId, setSelectedBallId] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'photo' | null>(null);
  const ballButtons = useRef(new Map<string, HTMLButtonElement>());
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

  function imageFor(ball: Pick<TreeBall, 'id' | 'photo'>) {
    return photos[ball.id]?.url ?? (ball.photo ? savedUrls[ball.photo] : undefined);
  }

  const preview = {
    ...draft,
    starPhoto: imageFor({ id: STAR_PHOTO_SLOT, photo: draft.starPhoto }) ?? null,
    rows: draft.rows.map((row) =>
      row.map((ball) => ({ ...ball, photo: imageFor(ball) ?? null })),
    ),
  };

  function editRow(index: number, update: (row: TreeBall[]) => TreeBall[]) {
    setDraft((current) => ({
      ...current,
      rows: current.rows.map((row, rowIndex) => (index === rowIndex ? update(row) : row)),
    }));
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
    try {
      const blob = await prepareTreePhoto(file);
      if (controller.signal.aborted) return;
      forgetPhoto(id);
      const url = URL.createObjectURL(blob);
      photoObjects.current.set(id, url);
      setPhotos((current) => ({ ...current, [id]: { blob, url } }));
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error('No pudimos preparar la foto', {
          id: treeToast,
          description: error instanceof Error ? error.message : 'Prueba con otra imagen.',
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
      const result = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!response.ok) {
        const details = {
          id: treeToast,
          description:
            typeof result?.error === 'string' ? result.error : 'Vuelve a intentarlo.',
        };
        if (response.status >= 400 && response.status < 500) {
          toast.warning('No se pudo guardar el árbol', details);
        } else {
          toast.error('No pudimos guardar el árbol', details);
        }
        return;
      }
      const saved = parseTreeSettings(result?.settings);
      if (!saved || !result?.photoUrls) {
        toast.warning('Guardado sin confirmar', {
          id: treeToast,
          description: 'Recarga el editor antes de volver a editar.',
        });
        return;
      }
      setDraft(saved);
      setSavedUrls(result.photoUrls);
      setPhotos({});
      photoObjects.current.forEach((url) => URL.revokeObjectURL(url));
      photoObjects.current.clear();
      toast.success('Árbol guardado', {
        id: treeToast,
        description:
          'Recarga la fuente en tu programa de transmisión para aplicar los cambios.',
        duration: 8000,
      });
    } catch {
      if (!controller.signal.aborted) {
        toast.error('No pudimos guardar el árbol', {
          id: treeToast,
          description: 'Vuelve a intentarlo.',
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
              }}
            />
          </label>
        </fieldset>
        <fieldset className={styles.starPhoto} disabled={busy !== null}>
          <legend>
            Foto de la estrella <span>Opcional</span>
          </legend>
          <TreePhotoFields
            hasPhoto={Boolean(photos[STAR_PHOTO_SLOT] || draft.starPhoto)}
            pickPhoto={(file) => void pickPhoto(STAR_PHOTO_SLOT, file)}
            clearPhoto={() => {
              forgetPhoto(STAR_PHOTO_SLOT);
              setDraft((current) => ({ ...current, starPhoto: null }));
            }}
            clearLabel="Quitar foto"
          />
        </fieldset>
        <section className={styles.ornaments} aria-labelledby="tree-ornaments">
          <h2 id="tree-ornaments">Bolas del árbol</h2>
          <p className={styles.hint}>
            Selecciona una bola para cambiar su foto, nombre o posición.
          </p>
          {draft.rows.map((row, rowIndex) => {
            const position = row.findIndex((ball) => ball.id === selectedBallId);
            const ball = row[position];
            const limit = TREE_ROW_LIMITS[rowIndex];

            return (
              <fieldset key={rowIndex} className={styles.row} disabled={busy !== null}>
                <legend>
                  Fila {rowIndex + 1}{' '}
                  <span>
                    {row.length} de {limit}
                  </span>
                </legend>
                <div className={styles.ballList}>
                  {row.map((item, index) => {
                    const isSelected = item.id === selectedBallId;
                    return (
                      <button
                        key={item.id}
                        ref={(button) => {
                          if (button) ballButtons.current.set(item.id, button);
                          else ballButtons.current.delete(item.id);
                        }}
                        className={styles.ballButton}
                        type="button"
                        aria-label={`Fila ${rowIndex + 1}, bola ${index + 1}${item.name.trim() ? `: ${item.name.trim()}` : ''}`}
                        aria-expanded={isSelected}
                        aria-controls={isSelected ? 'tree-ball-editor' : undefined}
                        onClick={() => setSelectedBallId(isSelected ? null : item.id)}
                      >
                        <TreeAvatar image={imageFor(item)} />
                        <span>{item.name.trim() || `Bola ${index + 1}`}</span>
                      </button>
                    );
                  })}
                  {row.length < limit && (
                    <button
                      className={styles.ballButton}
                      data-add-ball
                      type="button"
                      aria-label={`Agregar bola a la fila ${rowIndex + 1}`}
                      onClick={() => {
                        const id = crypto.randomUUID();
                        editRow(rowIndex, (current) => [
                          ...current,
                          { id, name: '', photo: null },
                        ]);
                        setSelectedBallId(id);
                      }}
                    >
                      <span className={styles.addIcon} aria-hidden="true">
                        +
                      </span>
                      <span>Agregar</span>
                    </button>
                  )}
                </div>
                {ball && (
                  <BallFields
                    key={ball.id}
                    ball={ball}
                    position={position}
                    count={row.length}
                    image={imageFor(ball)}
                    close={() => {
                      ballButtons.current.get(ball.id)?.focus();
                      setSelectedBallId(null);
                    }}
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
                    remove={(button) => {
                      const neighbor = row[position + 1] ?? row[position - 1];
                      const focusTarget = neighbor
                        ? ballButtons.current.get(neighbor.id)
                        : button
                            .closest('fieldset')
                            ?.querySelector<HTMLButtonElement>('[data-add-ball]');
                      focusTarget?.focus();
                      setSelectedBallId(null);
                      forgetPhoto(ball.id);
                      editRow(rowIndex, (current) =>
                        current.filter((item) => item.id !== ball.id),
                      );
                    }}
                  />
                )}
              </fieldset>
            );
          })}
        </section>
        <div className={styles.save}>
          <button className="primary-link" type="submit" disabled={busy !== null}>
            {busy === 'save'
              ? 'Guardando…'
              : busy === 'photo'
                ? 'Preparando foto…'
                : 'Guardar árbol'}
          </button>
        </div>
      </form>
      <details className={styles.source}>
        <summary>Usar en LIVE Studio u OBS</summary>
        <OverlaySource url={sourceUrl} openLabel="Abrir mi árbol" privateLink />
        <OverlayResolutionGuide size={modTree.size} />
      </details>
    </div>
  );
}
