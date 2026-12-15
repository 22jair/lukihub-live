import { connectFortuneSource } from './live.mjs';
import { categories, defaultFortuneSettings, fortuneCardBackground } from './model.mjs';
import { phrases } from './phrases.mjs';

function start() {
  const params = new URLSearchParams(location.search);
  const privateSource = params.has('overlay');
  const id = params.get('overlay');
  const key = new URLSearchParams(location.hash.slice(1)).get('key');
  const error = document.querySelector('#fortune-error');
  const showError = (message) => {
    error.textContent = message;
    error.hidden = !message;
  };
  if (
    privateSource &&
    (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id ?? '') ||
      !/^[a-f0-9]{64}$/.test(key ?? ''))
  ) {
    showError('El enlace de la galleta no es válido. Revisa el enlace privado.');
    return;
  }
  let settings;
  const configure = (saved) => {
    settings = saved;
    const card = document.querySelector('.fortune-source-card');
    card.dataset.theme = settings.theme;
    card.dataset.transparent = String(settings.background === 'transparent');
    card.style.background = fortuneCardBackground(settings.background) ?? '';
    const scene = document.querySelector('.fortune-scene');
    const christmas = settings.theme === 'christmas';
    scene.dataset.theme = settings.theme;
    scene.querySelectorAll('.fortune-half img').forEach((image) => {
      image.src = `cookie-${settings.theme}.webp`;
    });
    if (christmas) {
      const decor = scene.querySelector('.fortune-christmas-decor');
      const trim = document.createElement('img');
      trim.src = 'christmas-trim.svg';
      trim.alt = '';
      trim.className = 'fortune-christmas-trim';
      decor.append(trim);
      decor.hidden = false;
    }
    scene.dataset.phase = privateSource ? 'idle' : 'revealed';
    scene.querySelector('.fortune-paper').hidden = privateSource;
    if (!privateSource) {
      // El catálogo conserva su muestra; la fuente privada espera cerrada.
      const phrase = phrases.find(({ id }) => id === 'suerte-1');
      scene.querySelector('.fortune-category').textContent = categories.find(
        ({ id }) => id === phrase.category,
      ).label;
      scene.querySelector('.fortune-message').textContent = phrase.text;
    }
    scene.hidden = false;
    card.hidden = false;
  };
  if (privateSource) {
    const scene = document.querySelector('.fortune-scene');
    document.body.classList.add('fortune-live');
    const connect = () =>
      connectFortuneSource({
        root: scene,
        settings,
        id,
        key,
        onSettings: configure,
        onError: (message) => {
          if (!settings || !message) showError(message);
        },
      });
    let disconnect = connect();
    window.addEventListener('pagehide', () => disconnect());
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        disconnect();
        disconnect = connect();
      }
    });
  } else {
    configure(defaultFortuneSettings);
  }
}

start();
