import {
  AUDIENCE_GROUPS,
  DEFAULT_AUDIENCE,
  audienceGroups,
} from '../../../public/shared/live-audience.mjs';
import type { AudienceRule } from '../../../public/shared/live-audience.mjs';

export function audienceLabel(rule: Partial<AudienceRule>) {
  const audience = rule.audience ?? DEFAULT_AUDIENCE;
  if (audience === 'public') return 'Público';
  return audienceGroups(audience)
    .map((group) =>
      group === 'fan_club'
        ? `Quiéreme nivel ${rule.minimumFanLevel}+`
        : AUDIENCE_GROUPS[group],
    )
    .join(' · ');
}
