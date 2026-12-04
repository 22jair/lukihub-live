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
  remove: () => void;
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
}: BallFieldsProps) {
  const number = position + 1;
  return (
    <div className={styles.ball}>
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
      <div className={styles.ballBody}>
        <label>
          Nombre de la bola {number}
          <input
            type="text"
            value={ball.name}
            maxLength={TREE_NAME_LIMIT}
            onChange={(event) => rename(event.currentTarget.value)}
          />
        </label>
        <label>
          Foto de la bola {number}
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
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
        <button type="button" onClick={remove} aria-label={`Quitar bola ${number}`}>
          Quitar
        </button>
      </div>
    </div>
  );
}
