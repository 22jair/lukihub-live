// Public metadata only; credentials and requests stay on the server.
export const defaultVoiceAvatar = '/voice-avatars/default.png';
export function getVoiceAvatar(voice) {
  return voice.avatar ?? defaultVoiceAvatar;
}
export const chatVoices = Object.freeze(
  [
    {
      key: 'paisana_jacinta',
      command: 'vpj',
      label: 'Paisana Jacinta',
      avatar: '/voice-avatars/paisana_jacinta.webp',
      provider: 'fish',
      voiceId: '61e907797ce848be99652566fe145125',
    },
    {
      key: 'homero_simpson',
      command: 'vhs',
      label: 'Homero Simpson',
      avatar: '/voice-avatars/homero_simpson.webp',
      provider: 'fish',
      voiceId: '134d19eda4c64cb0b2a84d93e327be3b',
    },
    {
      key: 'stitch',
      command: 'vst',
      label: 'Stitch',
      avatar: '/voice-avatars/stitch.webp',
      provider: 'fish',
      voiceId: 'b7bf6ab569ee48b4ba9d1e98c3767ab9',
    },
    {
      key: 'goku',
      command: 'vgk',
      label: 'Goku',
      avatar: '/voice-avatars/goku.webp',
      provider: 'fish',
      voiceId: '9f850ee9ada24b20a6866825eaefd3f8',
    },
    {
      key: 'mickey_mouse',
      command: 'vmm',
      label: 'Mickey Mouse',
      avatar: '/voice-avatars/mickey_mouse.webp',
      provider: 'fish',
      voiceId: 'a73c21076a8b47b7a17883ccb8a3e3a4',
    },
    {
      key: 'barney',
      command: 'vbn',
      label: 'Barney',
      avatar: '/voice-avatars/barney.webp',
      provider: 'fish',
      voiceId: '3c7dc89e37cc4907a7262df3cda01686',
    },
    {
      key: 'keiko_fujimori',
      command: 'vkf',
      label: 'Keiko Fujimori',
      avatar: '/voice-avatars/keiko_fujimori.webp',
      provider: 'fish',
      voiceId: '6def7fecbc9b49da95364466ae696879',
    },
    {
      key: 'alberto_fujimori',
      command: 'vaf',
      label: 'Alberto Fujimori',
      avatar: '/voice-avatars/alberto_fujimori.webp',
      provider: 'fish',
      voiceId: '1c16c9b955c64fd2821d83b35614abd3',
    },
    {
      key: 'el_chavo',
      command: 'vchavo',
      label: 'El Chavo',
      avatar: '/voice-avatars/el_chavo.webp',
      provider: 'fish',
      voiceId: '2b16da21d37b4398add33a2a6d8e420e',
    },
    {
      key: 'kiko',
      command: 'vkiko',
      label: 'Kiko',
      avatar: '/voice-avatars/kiko.webp',
      provider: 'fish',
      voiceId: 'b6c810ebace844ada275e90cf1aab35c',
    },
    {
      key: 'bart_simpson',
      command: 'vbs',
      label: 'Bart Simpson',
      avatar: '/voice-avatars/bart_simpson.webp',
      provider: 'fish',
      voiceId: '8c367f956a4c426c8382cf1517d9dea4',
    },
    {
      key: 'bob_esponja',
      command: 'vbe',
      label: 'Bob Esponja',
      avatar: '/voice-avatars/bob_esponja.webp',
      provider: 'fish',
      voiceId: 'd7a0824746854b5f894014f1fee7c83f',
    },
    {
      key: 'porky',
      command: 'vporky',
      label: 'Porky',
      avatar: '/voice-avatars/porky.webp',
      provider: 'fish',
      voiceId: '322311dc351c41a098731cd3466dc994',
    },
    {
      key: 'pablo_backyardigans',
      command: 'vpb',
      label: 'Pablo · Backyardigans',
      avatar: '/voice-avatars/pablo_backyardigans.webp',
      provider: 'fish',
      voiceId: 'd4d6eb46bce24ae58d247739d01f609a',
    },
    {
      key: 'bad_bunny',
      command: 'vbb',
      label: 'Bad Bunny',
      avatar: '/voice-avatars/bad_bunny.webp',
      provider: 'fish',
      voiceId: '157fdeace1564ef59edfdceea2529e7d',
    },
    {
      key: 'bad_bunny_musica',
      command: 'vbbm',
      label: 'Bad Bunny Música',
      avatar: '/voice-avatars/bad_bunny_musica.webp',
      provider: 'fish',
      voiceId: '6b95e07214b745f68086b82f1a817315',
    },
    {
      key: 'minions',
      command: 'vmn',
      label: 'Minions',
      avatar: '/voice-avatars/minions.webp',
      provider: 'fish',
      voiceId: '1869128dc05a4e238980400fbdc6dbfb',
    },
    {
      key: 'colombiana',
      command: 'vmc',
      label: 'Colombiana',
      avatar: '/voice-avatars/colombiana.webp',
      provider: 'fish',
      voiceId: '36aa57efa60844bbaacb3e71ce322640',
    },
    {
      key: 'susy_diaz',
      command: 'vsd',
      label: 'Susy Díaz',
      avatar: '/voice-avatars/susy_diaz.webp',
      provider: 'fish',
      voiceId: 'bbd4e6b4f3af48bd9297c0f9cb0559ae',
    },
    {
      key: 'bebe',
      command: 'vbebe',
      label: 'Bebé',
      avatar: '/voice-avatars/bebe.webp',
      provider: 'fish',
      voiceId: '3c6210107c2b4c2c82c7b236253a96e5',
    },
    {
      key: 'melcochita',
      command: 'vmel',
      label: 'Melcochita',
      avatar: '/voice-avatars/melcochita.webp',
      provider: 'fish',
      voiceId: 'f5a97f9b5a3f4a2f8b8c1f6fefe410ad',
    },
    {
      key: 'wendy_guevara',
      command: 'vwg',
      label: 'Wendy Guevara',
      avatar: '/voice-avatars/wendy_guevara.webp',
      provider: 'fish',
      voiceId: '5a48b199c5af4b6c87d34a536c4813f0',
    },
  ].map((voice) => Object.freeze({ ...voice, avatar: getVoiceAvatar(voice) })),
);
const keys = new Map();
const commands = new Map();
for (const voice of chatVoices) {
  if (
    !/^[a-z][a-z0-9_]{0,63}$/.test(voice.key) ||
    voice.key === 'browser' ||
    !/^[a-z][a-z0-9]{0,31}$/.test(voice.command) ||
    voice.command === 'voz' ||
    !voice.label ||
    !voice.avatar ||
    !voice.provider ||
    !voice.voiceId ||
    keys.has(voice.key) ||
    commands.has(voice.command)
  )
    throw new Error('Catálogo de voces no válido.');
  keys.set(voice.key, voice);
  commands.set(voice.command, voice);
}
export const defaultChatVoice = chatVoices[0];
export const voiceCommandPrefix = new RegExp(
  '^\\s*!(' + chatVoices.map((v) => v.command).join('|') + ')(?:\\s+|$)',
  'i',
);
export function getChatVoice(key) {
  return typeof key === 'string' ? (keys.get(key) ?? null) : null;
}
export function getVoiceByCommand(command) {
  return typeof command === 'string'
    ? (commands.get(command.toLowerCase()) ?? null)
    : null;
}
export const liveVoiceClipPrefix = 'voice-live:';
export const previewVoiceClipPrefix = 'voice-preview:';

export const voiceTraceHeader = 'X-Lukihub-Voice-Trace';
export const voiceClipHeader = 'X-Lukihub-Voice-Clip';

export function isVoiceTraceId(value) {
  return (
    typeof value === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value)
  );
}

export function traceVoice(flow, traceId, stage, outcome) {
  if (!isVoiceTraceId(traceId)) return;
  console.info(JSON.stringify({ event: 'voice-trace', flow, traceId, stage, outcome }));
}
