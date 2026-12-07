import Link from 'next/link';
import { OverlayCollection } from '../../features/catalog/components/overlay-collection';
import { studioAudioStickers, studioHome } from '../../features/studio/routes';

export default function Home() {
  return (
    <main className="page-width">
      <a className="skip-link" href="#overlays">
        Saltar a los overlays
      </a>
      <section className="intro" aria-labelledby="page-title">
        <h1 id="page-title">
          Tu estudio para <em>crear en vivo</em>
        </h1>
        <div className="hero-copy">
          <p>
            Personaliza tus transmisiones y crea nuevas formas de interactuar con tu
            comunidad.
          </p>
          <Link className="primary-link" href={studioHome} prefetch={false}>
            Entrar a mi estudio
          </Link>
        </div>
      </section>
      <OverlayCollection />
      <section className="landing-section" id="sonidos" aria-labelledby="sounds-title">
        <div className="sounds-copy">
          <p className="eyebrow">AUDIO PARA TU LIVE</p>
          <h2 id="sounds-title">Cada sticker puede tener su propio sonido.</h2>
          <p>
            Sube un MP3, asígnalo a un sticker y escúchalo cuando aparezca en el chat de
            tu transmisión.
          </p>
          <Link className="primary-link" href={studioAudioStickers} prefetch={false}>
            Preparar mis sonidos
          </Link>
        </div>
        <div className="sounds-preview" aria-label="Ejemplo de sticker con sonido">
          <span className="sounds-preview-label">EN TU LIVE</span>
          <div className="sounds-preview-card">
            <span className="sounds-sticker" aria-hidden="true">
              ✦
            </span>
            <div>
              <strong>Sticker recibido</strong>
              <span>Se reproduce tu MP3</span>
            </div>
            <span className="sounds-wave" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          </div>
          <p>Personaliza la reacción de tu comunidad.</p>
        </div>
      </section>
      <section className="landing-section" id="como-funciona" aria-labelledby="how-title">
        <h2 id="how-title">Cómo funciona</h2>
        <ol>
          <li>Inicia sesión con Google y conecta TikTok LIVE en Configuración.</li>
          <li>Elige un overlay o prepara tus sonidos en Mi estudio.</li>
          <li>Copia el enlace y añádelo como fuente en LIVE Studio u OBS.</li>
        </ol>
      </section>
    </main>
  );
}
