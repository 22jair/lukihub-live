import type { Metadata } from 'next';
import { modTree as overlay } from '../../../../features/catalog/overlays';
import { TreeEditor } from '../../../../features/community-tree/tree-editor';
import { getTreeEditor } from '../../../../features/community-tree/repository';
import { getStudioAccess } from '../../../../features/studio/access';
import styles from '../../../../features/studio/studio.module.css';

export const metadata: Metadata = { title: overlay.studioName };

export default async function ModTreePage() {
  const access = await getStudioAccess(overlay.studioPath);
  const editor = await getTreeEditor(access.user.id).catch(() => null);

  return (
    <div>
      <header className={styles.heading}>
        <h1>{overlay.studioName}</h1>
        <p>Personaliza los colores, las fotos y el orden de las bolas.</p>
      </header>
      {editor ? (
        <TreeEditor {...editor} />
      ) : (
        <section className={styles.card} role="alert">
          <p>No pudimos cargar tu árbol. Vuelve a intentarlo.</p>
          <a className="secondary-link" href={overlay.studioPath}>
            Volver a cargar
          </a>
        </section>
      )}
    </div>
  );
}
