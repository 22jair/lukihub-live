// Public metadata only; credentials and requests stay on the server.
export const chatVoices = Object.freeze(
  [
    {
      key: 'paisana_jacinta',
      command: 'vpj',
      label: 'Paisana Jacinta',
      provider: 'fish',
      voiceId: '61e907797ce848be99652566fe145125',
    },
    {
      key: 'homero_simpson',
      command: 'vhs',
      label: 'Homero Simpson',
      provider: 'fish',
      voiceId: '134d19eda4c64cb0b2a84d93e327be3b',
    },
    {
      key: 'stitch',
      command: 'vst',
      label: 'Stitch',
      provider: 'fish',
      voiceId: 'b7bf6ab569ee48b4ba9d1e98c3767ab9',
    },
    {
      key: 'goku',
      command: 'vgk',
      label: 'Goku',
      provider: 'fish',
      voiceId: '9f850ee9ada24b20a6866825eaefd3f8',
    },
    {
      key: 'mickey_mouse',
      command: 'vmm',
      label: 'Mickey Mouse',
      provider: 'fish',
      voiceId: 'a73c21076a8b47b7a17883ccb8a3e3a4',
    },
    {
      key: 'barney',
      command: 'vbn',
      label: 'Barney',
      provider: 'fish',
      voiceId: '3c7dc89e37cc4907a7262df3cda01686',
    },
  ].map((voice) => Object.freeze(voice)),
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
