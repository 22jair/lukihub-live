const test = require('node:test');
const assert = require('node:assert/strict');
const { createModuleLoader } = require('./load-typescript.cjs');
const { chatVoices } = require('../public/shared/chat-voices.mjs');

test('una voz nueva obtiene audiencia predeterminada; conserva las reglas anteriores', async () => {
  const fixture = {
    key: 'new_voice',
    command: 'new',
    label: 'Nueva',
    provider: 'fish',
    voiceId: 'new-id',
  };
  const shared = require('../public/shared/chat-voices.mjs');
  const { load } = createModuleLoader(
    {},
    {
      'server-only': {},
      '../../../public/shared/chat-voices.mjs': {
        ...shared,
        chatVoices: [...chatVoices, fixture],
      },
      '../auth/server': {
        createServerAuthClient: async () => ({
          from: () => ({
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    audience: 'public',
                    minimum_fan_level: null,
                    revision: 4,
                    voice_rules: {
                      paisana_jacinta: { audience: 'moderators', minimumFanLevel: null },
                      homero_simpson: { audience: 'fan_club', minimumFanLevel: 10 },
                    },
                  },
                }),
              }),
            }),
          }),
        }),
      },
    },
  );
  const settings = await load(
    '../src/features/chat-voice/settings-repository.ts',
  ).getChatVoiceSettings('owner');
  assert.equal(settings.voiceRules.paisana_jacinta.audience, 'moderators');
  assert.equal(settings.voiceRules.homero_simpson.minimumFanLevel, 10);
  assert.equal(settings.voiceRules.new_voice.audience, 'moderators_and_subscribers');
});

test('guardar una regla llama a la RPC de actualización parcial sin enviar un propietario', async () => {
  let supplied;
  const { load } = createModuleLoader(
    {},
    {
      'server-only': {},
      '../auth/server': {
        createServerAuthClient: async () => ({
          rpc: (name, args) => {
            assert.equal(name, 'set_live_chat_voice_rule');
            supplied = args;
            return {
              single: async () => ({
                data: {
                  audience: 'moderators',
                  minimum_fan_level: null,
                  revision: 2,
                  voice_rules: {
                    homero_simpson: { audience: 'public', minimumFanLevel: null },
                  },
                },
              }),
            };
          },
        }),
      },
    },
  );
  const { storeChatVoiceSettings } = load(
    '../src/features/chat-voice/settings-repository.ts',
  );
  const saved = await storeChatVoiceSettings(
    'owner',
    { audience: 'public', minimumFanLevel: null },
    'homero_simpson',
  );
  assert.equal(saved.voiceRules.homero_simpson.audience, 'public');
  assert.deepEqual(JSON.parse(JSON.stringify(supplied)), {
    p_voice: 'homero_simpson',
    p_audience: 'public',
    p_minimum_fan_level: null,
  });
  await assert.rejects(
    storeChatVoiceSettings(
      'owner',
      { audience: 'public', minimumFanLevel: null },
      'unknown',
    ),
  );
});

test('el panel genera selector y audiencia para una tercera voz sin formularios nuevos', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const shared = require('../public/shared/chat-voices.mjs');
  const voices = [
    ...chatVoices,
    {
      key: 'third',
      command: 'third',
      label: 'Tercera voz',
      provider: 'another',
      voiceId: 'hash',
    },
  ];
  const { load } = createModuleLoader(
    {},
    {
      '../../../public/shared/chat-voices.mjs': { ...shared, chatVoices: voices },
      './settings-actions': { saveChatVoiceAudience: assert.fail },
      './use-chat-reader': {
        useChatReader: () => ({
          enabled: false,
          reading: false,
          status: '',
          error: '',
          stop() {},
          start() {},
        }),
      },
    },
  );
  const { ChatVoicePanel } = load('../src/features/chat-voice/chat-voice-panel.tsx');
  const rule = { audience: 'moderators', minimumFanLevel: null };
  const html = renderToStaticMarkup(
    React.createElement(ChatVoicePanel, {
      section: 'catalog',
      initialAudience: rule,
      initialVoiceAudiences: Object.fromEntries(voices.map((v) => [v.key, rule])),
    }),
  );
  assert.match(html, /value="third"/);
  assert.match(html, /Tercera voz/);
  assert.match(html, /Guardar audiencia de !third/);
  assert.match(html, /Buscar voz o comando/);
  assert.match(html, /voice-avatars\/paisana_jacinta\.webp/);
  assert.doesNotMatch(html, /Activar lectura/);

  const readerHtml = renderToStaticMarkup(
    React.createElement(ChatVoicePanel, {
      section: 'reader',
      initialAudience: rule,
      initialVoiceAudiences: Object.fromEntries(voices.map((v) => [v.key, rule])),
    }),
  );
  assert.match(readerHtml, /Activar lectura/);
  assert.doesNotMatch(readerHtml, /Voces del catálogo/);
});
