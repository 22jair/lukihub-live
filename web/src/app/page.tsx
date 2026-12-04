import { OverlayCollection } from '../features/catalog/components/overlay-collection';

export default function Home() {
  return (
    <>
      <a className="skip-link" href="#collection">
        Saltar a los overlays
      </a>
      <main className="page-width">
        <section className="intro" aria-labelledby="page-title">
          <div>
            <p className="eyebrow">UN ESPACIO PARA CREAR EN VIVO</p>
            <h1 id="page-title">
              Tu live.
              <br />
              <em>Tu universo.</em>
            </h1>
          </div>
          <div className="hero-copy">
            <span className="hero-rule" aria-hidden="true" />
            <p>
              Pequeños detalles.
              <br />
              Una experiencia que se siente tuya.
            </p>
            <p className="hero-description">
              Un lugar para tu comunidad y una jarra que cobra vida con sus regalos.
            </p>
          </div>
        </section>
        <OverlayCollection />
      </main>
    </>
  );
}
