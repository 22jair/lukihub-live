export const paisanaJacinta = {
  key: 'paisana_jacinta',
  command: 'pj',
  label: 'Paisana Jacinta',
  referenceId: '61e907797ce848be99652566fe145125',
};

export const paisanaJacintaPrefix = /^\s*!pj(?:\s+|$)/i;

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
