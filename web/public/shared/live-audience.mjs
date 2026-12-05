export const AUDIENCE_GROUPS = {
  moderators: 'Moderadores',
  subscribers: 'Suscriptores',
  fan_club: 'Quiéreme',
};

const audiences = {
  public: [],
  moderators: ['moderators'],
  subscribers: ['subscribers'],
  fan_club: ['fan_club'],
  moderators_and_subscribers: ['moderators', 'subscribers'],
  moderators_and_fan_club: ['moderators', 'fan_club'],
  subscribers_and_fan_club: ['subscribers', 'fan_club'],
  moderators_and_subscribers_and_fan_club: ['moderators', 'subscribers', 'fan_club'],
};

export const DEFAULT_AUDIENCE = 'moderators_and_subscribers';
export const MAX_FAN_LEVEL = 999;

export function isAudience(value) {
  return typeof value === 'string' && Object.hasOwn(audiences, value);
}

export function audienceGroups(audience) {
  return audiences[audience];
}

export function audienceFromGroups(groups) {
  if (!groups.length) return null;
  return (
    Object.entries(audiences).find(
      ([, included]) =>
        included.length === groups.length &&
        included.every((group) => groups.includes(group)),
    )?.[0] ?? null
  );
}

export function parseAudienceRule(audience, minimumFanLevel) {
  if (!isAudience(audience)) return null;
  if (!audienceGroups(audience).includes('fan_club')) {
    return { audience, minimumFanLevel: null };
  }
  if (
    !Number.isInteger(minimumFanLevel) ||
    minimumFanLevel < 1 ||
    minimumFanLevel > MAX_FAN_LEVEL
  ) {
    return null;
  }
  return { audience, minimumFanLevel };
}

export function allowsAudience({ audience = DEFAULT_AUDIENCE, minimumFanLevel }, viewer) {
  if (audience === 'public') return true;
  if (!isAudience(audience)) return false;
  return audienceGroups(audience).some((group) => {
    if (group === 'moderators') return viewer?.moderator === true;
    if (group === 'subscribers') return viewer?.subscriber === true;
    return (
      Number.isInteger(minimumFanLevel) &&
      minimumFanLevel > 0 &&
      Number.isInteger(viewer?.fanLevel) &&
      viewer.fanLevel >= minimumFanLevel
    );
  });
}
