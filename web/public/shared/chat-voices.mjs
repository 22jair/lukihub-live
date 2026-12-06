export const paisanaJacinta = {
  key: 'paisana_jacinta',
  command: 'vpj',
  label: 'Paisana Jacinta',
  referenceId: '61e907797ce848be99652566fe145125',
};

export const homeroSimpson = {
  key: 'homero_simpson',
  command: 'vhs',
  label: 'Homero Simpson',
  referenceId: '134d19eda4c64cb0b2a84d93e327be3b',
};

export const fishVoicePrefix = /^\s*!(vpj|vhs)(?:\s+|$)/i;

export function getFishVoice(command) {
  return command.toLowerCase() === homeroSimpson.command ? homeroSimpson : paisanaJacinta;
}

export const pjTraceHeader = 'X-Lukihub-Pj-Trace';
export const pjClipHeader = 'X-Lukihub-Pj-Clip';

export function isPjTraceId(value) {
  return (
    typeof value === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value)
  );
}

export function tracePj(flow, traceId, stage, outcome) {
  if (!isPjTraceId(traceId)) return;
  console.info(JSON.stringify({ event: 'pj-trace', flow, traceId, stage, outcome }));
}
