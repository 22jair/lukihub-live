import styles from './overlay-resolution-guide.module.css';

interface OverlayResolutionGuideProps {
  size: { readonly width: number; readonly height: number };
}

export function OverlayResolutionGuide({ size }: OverlayResolutionGuideProps) {
  return (
    <section className={styles.guide} aria-label="Resoluciones para LIVE Studio">
      <p className={styles.title}>Resolución personalizada</p>
      <dl className={styles.options}>
        <div>
          <dt>Estándar</dt>
          <dd>
            W {size.width} × H {size.height} px
          </dd>
        </div>
        <div>
          <dt>Mayor nitidez (2×)</dt>
          <dd>
            W {size.width * 2} × H {size.height * 2} px
          </dd>
        </div>
      </dl>
      <p className={styles.note}>
        Activa «Resolución personalizada» en LIVE Studio. Usa la opción 2× para mayor
        nitidez y ajusta después el tamaño en tu escena conservando las proporciones.
      </p>
    </section>
  );
}
