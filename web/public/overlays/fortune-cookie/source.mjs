import { phrases } from './phrases.mjs';

// Muestra estática del catálogo. La demostración interactiva vive en /galleta.
document.querySelector('.fortune-message').textContent = phrases.find(
  ({ id }) => id === 'suerte-1',
).text;
