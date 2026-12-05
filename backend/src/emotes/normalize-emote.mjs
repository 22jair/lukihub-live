// TikTok BadgeSceneType: ADMIN, SUBSCRIBER, NEW_SUBSCRIBER, FANS.
const MODERATOR_BADGE = 1;
const SUBSCRIBER_BADGES = new Set([4, 7]);
const FAN_CLUB_BADGE = 10;

function readId(value) {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) {
    return '';
  }
  const id = String(value ?? '');
  return /^[1-9]\d{0,29}$/.test(id) ? id : '';
}

export function readRoomCreator(state) {
  const room = state?.roomInfo?.data ?? state?.roomInfo;
  const owner = room?.owner ?? state?.roomInfo?.owner;
  return (
    readId(owner?.id_str) ||
    readId(owner?.idStr) ||
    readId(room?.owner_user_id_str) ||
    readId(room?.ownerUserIdStr) ||
    readId(owner?.id) ||
    readId(room?.ownerUserId) ||
    readId(room?.owner_user_id)
  );
}

export function readLiveProfileCreator(profile, roomId, username) {
  const user = profile?.data?.user;
  const profileRoomId = readId(user?.roomId);
  const profileUsername = user?.uniqueId;
  if (
    profile?.statusCode ||
    !profileRoomId ||
    profileRoomId !== readId(roomId) ||
    (typeof profileUsername === 'string' &&
      profileUsername.toLowerCase() !== username.toLowerCase())
  ) {
    return '';
  }
  return readId(user?.idStr) || readId(user?.id_str) || readId(user?.id);
}

function readFanLevel(value) {
  if (typeof value !== 'string' && typeof value !== 'number') {
    return 0;
  }
  return /^[1-9]\d{0,2}$/.test(String(value)) ? Number(value) : 0;
}

function readAudience(message) {
  const identity = message.userIdentity;
  const badges = Array.isArray(message.user?.badgeList) ? message.user.badgeList : [];
  const scenes = Array.isArray(message.userSceneTypes)
    ? message.userSceneTypes
    : badges.map((badge) => badge?.sceneType);
  const fanClubInfo = message.user?.fansClubInfo;
  const fanClub = message.user?.fansClub?.data;
  const fanClubAnchorId = readId(fanClub?.anchorId);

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
    if (fanClubAnchorId) scopedFanLevel = readFanLevel(fanClub.level);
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

export function normalizeEmoteMessage(message, kind) {
  const items = kind === 'emote' ? message?.emoteList : message?.emotes;
  if (!Array.isArray(items)) {
    return null;
  }

  const emotes = new Map();
  for (const entry of items.slice(0, 24)) {
    const item = kind === 'emote' ? entry : entry?.emote;
    const id = readId(item?.emoteId);
    if (id && !emotes.has(id)) {
      const urls = item.image?.urlList;
      const image = Array.isArray(urls)
        ? urls.find(
            (url) =>
              typeof url === 'string' && url.startsWith('https://') && url.length < 2048,
          )
        : '';
      emotes.set(id, { id, image: image || '' });
    }
  }
  if (!emotes.size) {
    return null;
  }

  return {
    roomId: readId(message.common?.roomId),
    messageId: readId(message.common?.msgId),
    audience: readAudience(message),
    emotes: [...emotes.values()],
  };
}
