import { useEffect, useRef } from 'react';
import { DEFAULT_TREE_PHOTO, TREE_NAME_LIMIT } from './model';
import type { TreeBall } from './model';
import styles from './tree-editor.module.css';

interface BallFieldsProps {
  ball: TreeBall;
  position: number;
  count: number;
  image: string | undefined;
  rename: (name: string) => void;
  pickPhoto: (file: File) => void;
  clearPhoto: () => void;
  move: (offset: -1 | 1) => void;
  remove: (button: HTMLButtonElement) => void;
  close: () => void;
}

export function TreeAvatar({ image }: { image: string | undefined }) {
  return (
    <img
      className={styles.avatar}
      src={image || DEFAULT_TREE_PHOTO}
      alt=""
      onError={(event) => {
        const avatar = event.currentTarget;
        if (avatar.getAttribute('src') !== DEFAULT_TREE_PHOTO)
          avatar.src = DEFAULT_TREE_PHOTO;
      }}
    />
  );
}

export function BallFields({
  ball,
  position,
  count,
  image,
  rename,
  pickPhoto,
  clearPhoto,
  move,
  remove,
  close,
}: BallFieldsProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  const number = position + 1;
  return (
    <section
      id="tree-ball-editor"
      className={styles.ball}
      aria-labelledby="tree-ball-heading"
    >
      <div className={styles.ballHeader}>
        <h3 id="tree-ball-heading" ref={heading} tabIndex={-1}>
          Editar bola {number}
        </h3>
        <button className={styles.textButton} type="button" onClick={close}>
          Listo
        </button>
      </div>
      <div className={styles.ballBody}>
        <label>
          Nombre
          <input
            type="text"
            value={ball.name}
            maxLength={TREE_NAME_LIMIT}
            onChange={(event) => rename(event.currentTarget.value)}
          />
        </label>
        <div className={styles.photoActions}>
          <label className={`${styles.textButton} ${styles.photoPicker}`}>
            {image ? 'Cambiar foto' : 'Subir foto'}
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              aria-describedby="tree-photo-hint"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file) pickPhoto(file);
              }}
            />
          </label>
          {image && (
            <button className={styles.textButton} type="button" onClick={clearPhoto}>
              Usar foto predeterminada
            </button>
          )}
        </div>
        <p className={styles.hint} id="tree-photo-hint">
          JPG, PNG o WebP · Hasta 10 MB.
        </p>
      </div>
      <div className={styles.ballActions}>
        <button
          type="button"
          aria-label={`Mover bola ${number} a la izquierda`}
          disabled={position === 0}
          onClick={() => move(-1)}
        >
          ←
        </button>
        <button
          type="button"
          aria-label={`Mover bola ${number} a la derecha`}
          disabled={position === count - 1}
          onClick={() => move(1)}
        >
          →
        </button>
        <button
          className={styles.removeBall}
          type="button"
          onClick={(event) => remove(event.currentTarget)}
          aria-label={`Quitar bola ${number}`}
        >
          Quitar
        </button>
      </div>
    </section>
  );
}
