import { connectFortuneSource } from './live.mjs';
import {
  categories,
  defaultFortuneSettings,
  fortuneCardBackground,
  parseFortuneSettings,
} from './model.mjs';
import { phrases } from './phrases.mjs';

async function start() {
  let settings = defaultFortuneSettings;
  let live;
  let id;
  let key;
  const params = new URLSearchParams(location.search);
  const privateSource = params.has('overlay');
  if (privateSource) {
    id = params.get('overlay');
    key = new URLSearchParams(location.hash.slice(1)).get('key');
    const controller = new AbortController();
    window.addEventListener('pagehide', () => controller.abort(), { once: true });
    try {
      if (
        !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id ?? '') ||
        !/^[a-f0-9]{64}$/.test(key ?? '')
      )
        throw new Error();
      const response = await fetch(`/api/overlay-source/${id}/fortune`, {
        headers: { authorization: `Bearer ${key}` },
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      settings = parseFortuneSettings(data.settings);
      live = data.live;
      if (!settings) throw new Error();
    } catch {
      if (controller.signal.aborted) return;
      document.querySelector('.fortune-scene').hidden = true;
      const error = document.querySelector('#fortune-error');
      error.textContent =
        'No se pudo cargar la galleta. Revisa el enlace y recarga la fuente.';
      error.hidden = false;
      return;
    }
    if (controller.signal.aborted) return;
  }

  const card = document.querySelector('.fortune-source-card');
  card.dataset.theme = settings.theme;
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
  if (privateSource) {
    document.body.classList.add('fortune-live');
    let disconnect = connectFortuneSource({ root: scene, settings, id, key, live });
    window.addEventListener('pagehide', () => disconnect());
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) {
        disconnect();
        disconnect = connectFortuneSource({ root: scene, settings, id, key });
      }
    });
  }
}

void start();
