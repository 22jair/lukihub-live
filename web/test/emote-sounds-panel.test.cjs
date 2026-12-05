const assert = require('node:assert/strict');
const test = require('node:test');
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { createModuleLoader } = require('./load-typescript.cjs');

test('Mis stickers muestra el MP3 de cada regla y espera que el usuario abra el editor', () => {
  const emotes = ['20', '21', '22'].map((id) => ({
    id,
    creatorId: '10',
    username: 'ari',
    image: '',
  }));
  const rules = [
    { creatorId: '10', emoteId: '20', fileName: 'primero.mp3', enabled: true },
    { creatorId: '10', emoteId: '21', fileName: 'segundo.mp3', enabled: false },
  ];
  const { load } = createModuleLoader(
    {},
    {
      './use-sound-settings': {
        useSoundSettings: () => ({
          settings: { emotes, rules, assets: [], status: { state: 'disconnected' } },
        }),
      },
    },
  );
  const { EmoteSoundsPanel } = load(
    '../src/features/emote-sounds/components/emote-sounds-panel.tsx',
  );
  const html = renderToStaticMarkup(
    createElement(EmoteSoundsPanel, { sourceUrl: 'https://example.com/audio' }),
  );
  const rows = html.match(/<tr\b[^>]*>.*?<\/tr>/g);
  assert.match(
    rows.find((row) => row.includes('<small>20</small>')),
    /primero\.mp3.*Activo/,
  );
  assert.match(
    rows.find((row) => row.includes('<small>21</small>')),
    /segundo\.mp3.*En pausa/,
  );
  assert.match(
    rows.find((row) => row.includes('<small>22</small>')),
    /Asignar audio/,
  );
  assert.doesNotMatch(html, /data-selected="true"|Guardar sonido/);
});
