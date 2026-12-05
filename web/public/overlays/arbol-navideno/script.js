// Todos permanecen visibles. Cambia SPOTLIGHT_MS para ajustar el turno.
const SPOTLIGHT_MS = 3000;
// Filas de arriba hacia abajo; cada fila se lee de izquierda a derecha.
const originalProfiles = OverlayProfiles.place([
  ['jair', 141, 161],
  ['justin', 219, 161],
  ['enrique', 108, 245],
  ['fer', 180, 245],
  ['puntito', 252, 245],
  ['otito', 80, 331],
  ['astronauta', 180, 331],
  ['andre', 280, 331],
  ['erick', 57, 420],
  ['will', 139, 420],
  ['aldair', 221, 420],
  ['giovanny', 303, 420],
]);
const defaultPhoto = new URL('img/default-profile.webp', document.currentScript.src).href;
const params = new URLSearchParams(location.search);
const custom = params.has('tree') || params.get('custom') === '1';
const scene = document.querySelector('.tree-scene');
const container = document.getElementById('mods');
const activeName = document.getElementById('activeName');
const spotlight = document.getElementById('spotlight');
const starPhotoImage = document.getElementById('star-photo');
const mods = [];
const cards = [];
let textTimer;
let rotation;
let renderedRows;

function createCard(mod, index) {
  const card = document.createElement('div');
  card.className = 'mod';
  card.style.cssText = `--x:${mod.x}px;--y:${mod.y}px;--delay:-${index * 0.63}s`;
  const button = document.createElement('button');
  button.className = 'mod-button';
  button.type = 'button';
  button.setAttribute('aria-label', `Destacar a ${mod.name}`);
  const image = new Image();
  image.src = mod.image || defaultPhoto;
  image.onerror = () => {
    image.onerror = null;
    image.src = defaultPhoto;
  };
  image.alt = mod.name;
  button.append(image);
  const name = document.createElement('span');
  name.className = 'mod-name';
  name.textContent = mod.label;
  name.classList.toggle('long-name', name.textContent.length > 8);
  if (mod.label) button.append(name);
  const spark = document.createElement('span');
  spark.className = 'mod-spark';
  spark.textContent = '\u2727';
  spark.setAttribute('aria-hidden', 'true');
  card.append(button, spark);
  container.append(card);
  return card;
}

function renderProfiles(profiles) {
  rotation?.destroy();
  clearTimeout(textTimer);
  mods.splice(0, mods.length, ...profiles);
  cards.splice(0, cards.length, ...profiles.map(createCard));
  container.replaceChildren(...cards);
  spotlight.hidden = profiles.length === 0 || (custom && !profiles[0].label);
  spotlight.classList.remove('changing');
  activeName.textContent = profiles[0]?.label ? profiles[0].name : '';
  rotation = OverlayCore.createRotation({
    cards,
    activeClass: 'active',
    interval: SPOTLIGHT_MS,
    onChange(index) {
      spotlight.classList.add('changing');
      clearTimeout(textTimer);
      textTimer = setTimeout(() => {
        spotlight.hidden = custom && !mods[index].label;
        activeName.textContent = mods[index].label ? mods[index].name : '';
        spotlight.classList.remove('changing');
      }, 280);
    },
  });
}

function mixColor(color, toward, amount) {
  const rgb = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16));
  return (
    '#' +
    rgb
      .map((channel) =>
        Math.round(channel + (toward - channel) * amount)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

function paintGradient(id, stops) {
  const elements = document.getElementById(id).querySelectorAll('stop');
  elements.forEach((stop, index) => stop.setAttribute('stop-color', stops[index]));
}

function paintTree(treeColor, starColor) {
  const tint = mixColor(treeColor, 255, 0.55);
  const starlight = mixColor(starColor, 255, 0.58);
  paintGradient('silk', [
    tint,
    treeColor,
    mixColor(treeColor, 255, 0.35),
    mixColor(treeColor, 0, 0.21),
  ]);
  paintGradient('star-gold', [
    starlight,
    starColor,
    mixColor(starColor, 0, 0.24),
    starlight,
  ]);
  paintGradient('star-aura', [starlight, starlight, starlight]);
  scene.style.setProperty('--tree-tint', tint);
  scene.style.setProperty('--star-tint', starColor);
  scene.style.setProperty('--star-light', starlight);
}

const customRows = [
  { y: 161, spacing: 78, max: 2 },
  { y: 245, spacing: 72, max: 3 },
  { y: 331, spacing: 72, max: 4 },
  { y: 420, spacing: 82, max: 4 },
];

function applySettings({ treeColor, starColor, starPhoto, rows }) {
  if (
    !custom ||
    !/^#[0-9a-f]{6}$/i.test(treeColor) ||
    !/^#[0-9a-f]{6}$/i.test(starColor) ||
    !Array.isArray(rows) ||
    rows.length !== customRows.length ||
    rows.some((row, index) => !Array.isArray(row) || row.length > customRows[index].max)
  ) {
    return false;
  }
  paintTree(treeColor, starColor);
  if (typeof starPhoto !== 'string' || !starPhoto) {
    starPhotoImage.removeAttribute('href');
  } else if (starPhotoImage.getAttribute('href') !== starPhoto) {
    starPhotoImage.setAttribute('href', starPhoto);
  }
  const signature = JSON.stringify(rows);
  if (signature !== renderedRows) {
    renderedRows = signature;
    const profiles = rows.flatMap((row, index) => {
      const { y, spacing } = customRows[index];
      return row.map((ball, position) => ({
        label: ball.name,
        name: ball.name || 'Bola ' + (index + 1) + '.' + (position + 1),
        image: ball.photo,
        x: 180 + (position - (row.length - 1) / 2) * spacing,
        y,
      }));
    });
    renderProfiles(profiles);
  }
  return true;
}

if (custom) scene.classList.add('tree-custom');
renderProfiles(custom ? [] : originalProfiles);
const svgNS = 'http://www.w3.org/2000/svg';
const svgElement = OverlayCore.svg;
// Capas de seda perlada: volumen suave sin agujas ni ramas puntiagudas.
const branches = document.getElementById('branches');
const tiers = [
  { top: 91, bottom: 197, width: 78 },
  { top: 171, bottom: 283, width: 109 },
  { top: 249, bottom: 372, width: 149 },
  { top: 334, bottom: 466, width: 165 },
];
// Pintar desde abajo para que cada capa se apoye sobre la siguiente.
[...tiers].reverse().forEach(({ top, bottom, width }) => {
  const left = 180 - width;
  const right = 180 + width;
  const edge = bottom - 14;
  const shape =
    'M180 ' +
    top +
    ' C' +
    (180 - width * 0.27) +
    ' ' +
    (top + 34) +
    ' ' +
    (left + 26) +
    ' ' +
    (edge - 22) +
    ' ' +
    left +
    ' ' +
    edge +
    ' C' +
    (left - 7) +
    ' ' +
    (edge + 9) +
    ' ' +
    (left + 17) +
    ' ' +
    (bottom + 2) +
    ' ' +
    (left + 36) +
    ' ' +
    (bottom - 3) +
    ' Q180 ' +
    (bottom + 16) +
    ' ' +
    (right - 36) +
    ' ' +
    (bottom - 3) +
    ' C' +
    (right - 17) +
    ' ' +
    (bottom + 2) +
    ' ' +
    (right + 7) +
    ' ' +
    (edge + 9) +
    ' ' +
    right +
    ' ' +
    edge +
    ' C' +
    (right - 26) +
    ' ' +
    (edge - 22) +
    ' ' +
    (180 + width * 0.27) +
    ' ' +
    (top + 34) +
    ' 180 ' +
    top +
    'Z';
  svgElement('path', { d: shape, class: 'silk-tier' }, branches);
  svgElement(
    'path',
    {
      d:
        'M' +
        (left + 5) +
        ' ' +
        (edge + 3) +
        ' Q' +
        (left + 24) +
        ' ' +
        (bottom + 4) +
        ' ' +
        (left + 39) +
        ' ' +
        (bottom - 1) +
        ' Q180 ' +
        (bottom + 14) +
        ' ' +
        (right - 39) +
        ' ' +
        (bottom - 1) +
        ' Q' +
        (right - 24) +
        ' ' +
        (bottom + 4) +
        ' ' +
        (right - 5) +
        ' ' +
        (edge + 3),
      class: 'pearl-hem',
    },
    branches,
  );
});
const decorations = document.getElementById('decorations');
// Petites suspensions dans les espaces entre les portraits.
[
  [180, 211],
  [180, 285],
  [109, 380],
  [251, 380],
  [31, 460],
  [330, 460],
].forEach(([x, y], i) => {
  const ornament = svgElement('g', { class: 'mini-ornament' }, decorations);
  ornament.style.transformOrigin = `${x}px ${y - 20}px`;
  ornament.style.animationDelay = `${-i * 0.8}s`;
  svgElement('path', { d: `M${x} ${y - 20} V${y - 5}`, class: 'mini-thread' }, ornament);
  svgElement(
    'circle',
    {
      cx: x,
      cy: y,
      r: i % 2 === 0 ? 5 : 4,
      class: i % 2 === 0 ? 'mini-pearl' : 'mini-pink',
    },
    ornament,
  );
  svgElement('circle', { cx: x - 1.5, cy: y - 1.5, r: 1.2, fill: '#fff9' }, ornament);
});
[
  [109, 181],
  [251, 181],
  [72, 286],
  [289, 286],
  [35, 370],
  [326, 370],
  [155, 463],
  [212, 463],
].forEach(([x, y], i) => {
  const sparkle = svgElement(
    'path',
    {
      d: `M${x - 4} ${y} Q${x} ${y} ${x} ${y - 6} Q${x} ${y} ${x + 4} ${y} Q${x} ${y} ${x} ${y + 6} Q${x} ${y} ${x - 4} ${y}`,
      class: 'tree-sparkle',
    },
    decorations,
  );
  sparkle.style.animationDelay = `${-i * 0.7}s`;
});
const wire = document.querySelector('.garland');
const length = wire.getTotalLength();
for (let i = 0; i < 35; i++) {
  const point = wire.getPointAtLength((length * i) / 34);
  const bulb = document.createElementNS(svgNS, 'circle');
  bulb.setAttribute('cx', point.x);
  bulb.setAttribute('cy', point.y);
  bulb.setAttribute('r', i % 3 === 0 ? '2.3' : '1.6');
  bulb.setAttribute('class', 'bulb');
  bulb.style.animationDelay = `-${i * 0.28}s`;
  document.getElementById('bulbs').append(bulb);
}
OverlayCore.ambientSnow(document.getElementById('snow'));
const viewport = OverlayCore.createViewport(
  document.querySelector('.tree-scene'),
  360,
  590,
  { center: true },
);
window.ModTree = {
  mods,
  cards,
  applySettings,
  highlight: (index) => rotation.highlight(index),
  pause: () => rotation.pause(),
  resume: () => rotation.resume(),
  destroy: () => {
    rotation.destroy();
    viewport.destroy();
    clearTimeout(textTimer);
  },
  viewport,
};
// Compatibilidad con controles locales que usan el nombre anterior.
window.AriTree = window.ModTree;
