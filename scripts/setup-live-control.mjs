import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const files = [
  new URL('../backend/.env', import.meta.url),
  new URL('../web/.env.local', import.meta.url),
];
const contents = files.map((path) =>
  existsSync(path) ? readFileSync(path, 'utf8') : '',
);
const values = contents.map(
  (text) => text.match(/^LIVE_CONTROL_SECRET=([a-f0-9]{64})\s*$/m)?.[1],
);
if (values[0] && values[1] && values[0] !== values[1])
  throw new Error('Las claves privadas existentes no coinciden. No se sobrescribieron.');
const secret = values.find(Boolean) || randomBytes(32).toString('hex');
files.forEach((path, index) => {
  const line = 'LIVE_CONTROL_SECRET=' + secret;
  const current = contents[index];
  const next = /^LIVE_CONTROL_SECRET=.*$/m.test(current)
    ? current.replace(/^LIVE_CONTROL_SECRET=.*$/m, line)
    : current.trimEnd() + '\n' + line + '\n';
  writeFileSync(path, next, 'utf8');
});
console.log('Control privado de Live configurado. Reinicia web y backend.');
