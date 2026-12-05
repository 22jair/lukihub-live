export const AUDIENCE_GROUPS: {
  readonly moderators: 'Moderadores';
  readonly subscribers: 'Suscriptores';
  readonly fan_club: 'Quiéreme';
};

export type AudienceGroup = keyof typeof AUDIENCE_GROUPS;
export type Audience =
  | 'public'
  | AudienceGroup
  | 'moderators_and_subscribers'
  | 'moderators_and_fan_club'
  | 'subscribers_and_fan_club'
  | 'moderators_and_subscribers_and_fan_club';

export interface AudienceRule {
  audience: Audience;
  minimumFanLevel: number | null;
}

export const DEFAULT_AUDIENCE: 'moderators_and_subscribers';
export const MAX_FAN_LEVEL: 999;
export function isAudience(value: unknown): value is Audience;
export function audienceGroups(audience: Audience): readonly AudienceGroup[];
export function audienceFromGroups(groups: readonly AudienceGroup[]): Audience | null;
export function parseAudienceRule(
  audience: unknown,
  minimumFanLevel: unknown,
): AudienceRule | null;
export function allowsAudience(
  rule: Partial<AudienceRule>,
  viewer?: { moderator?: boolean; subscriber?: boolean; fanLevel?: number },
): boolean;
