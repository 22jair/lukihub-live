// TikTok BadgeSceneType: ADMIN, SUBSCRIBER, NEW_SUBSCRIBER, FANS.
const MODERATOR_BADGE = 1;
const SUBSCRIBER_BADGES = new Set([4, 7]);
const FAN_CLUB_BADGE = 10;

function readFanLevel(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return 0;
  }
  return /^[1-9]\d{0,2}$/.test(String(value)) ? Number(value) : 0;
}

export function readViewerAudience(message) {
  const identity = message.userIdentity;
  const badges = Array.isArray(message.user?.badgeList) ? message.user.badgeList : [];
  const scenes = [
    ...(Array.isArray(message.userSceneTypes) ? message.userSceneTypes : []),
    ...badges.map((badge) => badge?.sceneType),
  ];
  const fanClubInfo = message.user?.fansClubInfo;
  const fanClub = message.user?.fansClub?.data;
  const anchor = fanClub?.anchorId;
  const anchorId =
    typeof anchor === 'number' && !Number.isSafeInteger(anchor)
      ? ''
      : String(anchor ?? '');
  const fanClubAnchorId = /^[1-9]\d{0,29}$/.test(anchorId) ? anchorId : '';

  let fanLevel = 0;
  let scopedFanLevel = 0;
  if (fanClubInfo?.isSleeping !== true) {
    fanLevel =
      readFanLevel(fanClubInfo?.fansLevel) || readFanLevel(message.teamMemberLevel);
    for (const badge of badges) {
      if (badge?.sceneType === FAN_CLUB_BADGE) {
        fanLevel = Math.max(
          fanLevel,
          readFanLevel(badge.privilegeLogExtra?.level) ||
            readFanLevel(badge.combine?.str),
        );
      }
    }
    if (fanClubAnchorId) {
      scopedFanLevel = readFanLevel(fanClub.level);
    }
  }

  return {
    moderator: identity?.isModeratorOfAnchor === true || scenes.includes(MODERATOR_BADGE),
    subscriber:
      identity?.isSubscriberOfAnchor === true ||
      message.user?.subscribeInfo?.isSubscribedToAnchor === true ||
      scenes.some((scene) => SUBSCRIBER_BADGES.has(scene)),
    fanLevel,
    fanClubAnchorId,
    scopedFanLevel,
  };
}

export function scopeViewerAudience(audience, creatorId) {
  const {
    moderator = false,
    subscriber = false,
    fanLevel = 0,
    fanClubAnchorId,
    scopedFanLevel = 0,
  } = audience ?? {};
  return {
    moderator,
    subscriber,
    fanLevel:
      creatorId && fanClubAnchorId === creatorId
        ? Math.max(fanLevel, scopedFanLevel)
        : fanLevel,
  };
}
