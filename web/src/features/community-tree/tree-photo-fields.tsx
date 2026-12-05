import { useId } from 'react';
import styles from './tree-editor.module.css';

interface TreePhotoFieldsProps {
  hasPhoto: boolean;
  pickPhoto: (file: File) => void;
  clearPhoto: () => void;
  clearLabel: string;
}

export function TreePhotoFields({
  hasPhoto,
  pickPhoto,
  clearPhoto,
  clearLabel,
}: TreePhotoFieldsProps) {
  const hint = useId();
  return (
    <>
      <div className={styles.photoActions}>
        <label className={`${styles.textButton} ${styles.photoPicker}`}>
          {hasPhoto ? 'Cambiar foto' : 'Subir foto'}
          <input
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            aria-describedby={hint}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) pickPhoto(file);
            }}
          />
        </label>
        {hasPhoto && (
          <button className={styles.textButton} type="button" onClick={clearPhoto}>
            {clearLabel}
          </button>
        )}
      </div>
      <p className={styles.hint} id={hint}>
        JPG, PNG o WebP · Hasta 10 MB.
      </p>
    </>
  );
}
