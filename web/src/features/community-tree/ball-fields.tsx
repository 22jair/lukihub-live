import { useEffect, useRef } from 'react';
import { DEFAULT_TREE_PHOTO, TREE_NAME_LIMIT } from './model';
import type { TreeBall } from './model';
import styles from './tree-editor.module.css';
import { TreePhotoFields } from './tree-photo-fields';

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
        <TreePhotoFields
          hasPhoto={Boolean(image)}
          pickPhoto={pickPhoto}
          clearPhoto={clearPhoto}
          clearLabel="Usar foto predeterminada"
        />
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
