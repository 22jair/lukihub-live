import { isAudience, parseAudienceRule } from '../../../public/shared/live-audience.mjs';

export class AudienceInputError extends Error {}

export function readAudienceForm(form: FormData) {
  const audience = form.get('audience');
  if (!isAudience(audience)) throw new AudienceInputError('Elige una audiencia válida.');
  const level = form.get('minimumFanLevel');
  const minimumFanLevel =
    typeof level === 'string' && /^[1-9]\d{0,2}$/.test(level) ? Number(level) : null;
  const rule = parseAudienceRule(audience, minimumFanLevel);
  if (!rule) throw new AudienceInputError('Ingresa un nivel mínimo válido de Quiéreme.');
  return rule;
}
