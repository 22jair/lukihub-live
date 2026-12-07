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
        <h2 id="sounds-title">Sonidos de emotes</h2>
        <p>
          Sube tus MP3 y elige qué sonido se reproduce cuando alguien envía un sticker en
          el chat.
        </p>
        <Link className="secondary-link" href={studioAudioStickers} prefetch={false}>
          Configurar sonidos
        </Link>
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
