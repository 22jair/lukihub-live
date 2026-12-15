import { categories } from '../../../public/overlays/fortune-cookie/model.mjs';
import { phrases } from '../../../public/overlays/fortune-cookie/phrases.mjs';
import { FortunePanel } from './fortune-panel';
import type { FortunePanelProps } from './fortune-panel';
import studio from '../studio/studio.module.css';
import styles from './fortune-panel.module.css';

export function FortuneDemo(props: FortunePanelProps = {}) {
  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <h1>Galleta de la suerte</h1>
        <p>
          Una pequeña sorpresa para tu comunidad. Elige un estilo y descubre tu fortuna.
        </p>
      </header>
      <div className={styles.layout}>
        <FortunePanel {...props} />
        <section className={studio.card} aria-labelledby="fortune-library">
          <h2 id="fortune-library">Explora las 180 predicciones</h2>
          <p>
            30 por categoría. Puedes leerlas aquí; el contenido es predefinido y no se
            edita.
          </p>
          <div className={styles.library}>
            {categories.map((category) => (
              <details key={category.id}>
                <summary>
                  {category.icon} {category.label} · 30 predicciones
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
        </section>
      </div>
    </div>
  );
}
