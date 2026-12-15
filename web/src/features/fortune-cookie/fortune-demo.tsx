import { categories } from '../../../public/overlays/fortune-cookie/model.mjs';
import { phrases } from '../../../public/overlays/fortune-cookie/phrases.mjs';
import { FortunePanel } from './fortune-panel';
import type { FortunePanelProps } from './fortune-panel';
import styles from './fortune-panel.module.css';

export function FortuneDemo(props: FortunePanelProps = {}) {
  return (
    <div className={styles.page} data-studio={Boolean(props.sourceUrl)}>
      <nav className={styles.breadcrumb} aria-label="Ruta de la página">
        <a href={props.sourceUrl ? '/panel/overlays' : '/'}>
          {props.sourceUrl ? 'Overlays' : 'Inicio'}
        </a>
        <span aria-hidden="true">/</span>
        <span>Galleta de la suerte</span>
      </nav>
      <header className={styles.heading}>
        <div>
          <h1>Galleta de la suerte</h1>
          <p>Convierte un regalo en una pequeña sorpresa para tu comunidad.</p>
        </div>
        <a className={styles.libraryLink} href="#fortune-library">
          Explorar predicciones <span aria-hidden="true">↓</span>
        </a>
      </header>
      <FortunePanel {...props} />
      <section
        id="fortune-library"
        className={styles.libraryCard}
        aria-label="Biblioteca de predicciones"
      >
        <details>
          <summary className={styles.librarySummary}>
            <span className={styles.sectionIcon} aria-hidden="true">
              ✧
            </span>
            <span>
              <strong>Explora las 180 predicciones</strong>
              <small>30 por categoría. El contenido es predefinido y no se edita.</small>
            </span>
            <span className={styles.disclosureArrow} aria-hidden="true">
              ⌄
            </span>
          </summary>
          <div className={styles.library}>
            {categories.map((category) => (
              <details key={category.id}>
                <summary>
                  <span aria-hidden="true">{category.icon}</span> {category.label}
                  <span className={styles.phraseCount}>30 predicciones</span>
                </summary>
                <ol>
                  {phrases
                    .filter((phrase) => phrase.category === category.id)
                    .map((phrase) => (
                      <li key={phrase.id}>{phrase.text}</li>
                    ))}
                </ol>
              </details>
            ))}
          </div>
        </details>
      </section>
    </div>
  );
}
