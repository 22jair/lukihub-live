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
  const html = renderToStaticMarkup(createElement(EmoteSoundsPanel));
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
  assert.doesNotMatch(html, /Biblioteca de audios|type="file"/);
  assert.match(html, /href="\/panel\/audio\/mis-audios"/);
});

for (const editor of [
  {
    name: 'sticker',
    module: '../src/features/emote-sounds/components/sound-rule-form.tsx',
    component: 'SoundForm',
    identity: {
      emote: { id: '20', creatorId: '10', username: 'ari', image: '' },
      ready: true,
    },
  },
  {
    name: 'regalo',
    module: '../src/features/gift-sounds/gift-sound-form.tsx',
    component: 'GiftSoundForm',
    identity: { gift: { id: '20', name: 'Rosa', coins: 1, image: '', global: true } },
  },
]) {
  test(`El editor de ${editor.name} conserva las mismas audiencias y Público desactiva las demás`, () => {
    const { load } = createModuleLoader();
    const Editor = load(editor.module)[editor.component];
    const props = { assets: [], ...editor.identity };
    const initialHtml = renderToStaticMarkup(createElement(Editor, props));
    assert.match(initialHtml, /name="audience" value="moderators_and_subscribers"/);
    const html = renderToStaticMarkup(
      createElement(Editor, {
        ...props,
        rule: { audience: 'moderators_and_fan_club', minimumFanLevel: 20 },
      }),
    );
    assert.match(html, /name="audience" value="moderators_and_fan_club"/);
    for (const group of ['Moderadores', 'Quiéreme']) {
      assert.match(html, new RegExp(`<input[^>]*checked=""[^>]*\\/>${group}<\\/label>`));
    }
    assert.match(html, /<input type="checkbox"\/>Suscriptores<\/label>/);
    assert.match(html, /name="minimumFanLevel"[^>]*value="20"/);
    const publicHtml = renderToStaticMarkup(
      createElement(Editor, { ...props, rule: { audience: 'public' } }),
    );
    assert.match(publicHtml, /name="audience" value="public"/);
    assert.match(publicHtml, /<input[^>]*checked=""[^>]*\/>Público<\/label>/);
    for (const group of ['Moderadores', 'Suscriptores', 'Quiéreme']) {
      assert.match(
        publicHtml,
        new RegExp(`<input[^>]*disabled=""[^>]*\\/>${group}<\\/label>`),
      );
    }
    assert.doesNotMatch(publicHtml, /name="minimumFanLevel"/);
  });
}

test('La selección de casillas guarda una combinación independiente del orden', () => {
  const { audienceFromGroups } = require('../public/shared/live-audience.mjs');
  assert.equal(audienceFromGroups(['fan_club']), 'fan_club');
  assert.equal(audienceFromGroups(['fan_club', 'moderators']), 'moderators_and_fan_club');
  assert.equal(
    audienceFromGroups(['subscribers', 'fan_club', 'moderators']),
    'moderators_and_subscribers_and_fan_club',
  );
  assert.equal(audienceFromGroups([]), null);
});
