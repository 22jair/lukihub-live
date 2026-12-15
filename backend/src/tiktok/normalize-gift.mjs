const STREAK_GIFT_TYPE = 1;
const MAX_GIFT_COUNT = 10000;
const DEDUPLICATION_TTL_MS = 15 * 60 * 1000;
const MAX_REMEMBERED_GIFTS = 5000;

function readCompletedGift(event, allowPartial = false) {
  if (!event || typeof event !== 'object') {
    return null;
  }

  const giftType = Number(
    event.gift?.type ??
      event.giftDetails?.giftType ??
      event.gift?.gift_type ??
      event.giftType,
  );

  if (!Number.isInteger(giftType) || giftType < 0) {
    return null;
  }

  const isStreak = giftType === STREAK_GIFT_TYPE;
  const hasFinished = event.repeatEnd === true || event.repeatEnd === 1;

  if (isStreak && !hasFinished && !allowPartial) {
    return null;
  }

  const count = Number(event.repeatCount ?? 1);
  const giftId = String(event.giftId ?? event.gift?.id ?? event.giftDetails?.id ?? '');
  const hasValidCount =
    Number.isSafeInteger(count) && count >= 1 && count <= MAX_GIFT_COUNT;

  if (!hasValidCount || !giftId) {
    return null;
  }

  return { giftType, giftId, count };
}

function readSender(event) {
  const username = String(event.user?.displayId ?? event.user?.uniqueId ?? '');
  const id = String(event.user?.id ?? event.user?.userId ?? username);

  return { username, id };
}

function identifyGift(event, gift, sender) {
  const groupId = String(event.groupId ?? '');
  const isIdentifiableStreak =
    gift.giftType === STREAK_GIFT_TYPE && groupId !== '' && groupId !== '0';

  if (isIdentifiableStreak) {
    return `streak:${sender.id}:${gift.giftId}:${groupId}`;
  }

  const messageId = String(event.common?.msgId ?? event.msgId ?? '');

  if (messageId && messageId !== '0') {
    return `message:${messageId}`;
  }

  return null;
}

function imageUrls(image) {
  if (typeof image === 'string') {
    return [image];
  }

  const urls = image?.urlList ?? image?.url_list ?? image?.url;
  return Array.isArray(urls) ? urls : [];
}

function readGiftImageUrl(event) {
  const candidates = [
    ...imageUrls(event.gift?.image),
    ...imageUrls(event.gift?.icon),
    ...imageUrls(event.giftDetails?.giftImage),
    event.giftPictureUrl,
    ...imageUrls(event.giftImage),
    ...imageUrls(event.extendedGiftInfo?.image),
    ...imageUrls(event.extendedGiftInfo?.icon),
  ];

  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || candidate.length > 4096) {
      continue;
    }

    try {
      const url = new URL(candidate);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        return url.href;
      }
    } catch {
      // Una imagen inválida no debe descartar un regalo válido.
    }
  }

  return null;
}

function normalizeGiftEvent(event, incremental) {
  const groupId = String(event?.groupId ?? '');
  const gift = readCompletedGift(event, incremental && groupId !== '' && groupId !== '0');

  if (!gift) {
    return null;
  }

  const sender = readSender(event);
  const identity = identifyGift(event, gift, sender);

  if (!identity) {
    return null;
  }

  const name =
    [
      incremental ? event.extendedGiftInfo?.name : undefined,
      event.gift?.name,
      event.giftDetails?.giftName,
      event.extendedGiftInfo?.name,
      event.giftName,
    ]
      .find((value) => typeof value === 'string' && value.trim())
      ?.trim() ?? 'Regalo';
  const imageUrl = incremental ? null : readGiftImageUrl(event);

  return {
    type: 'gift',
    id: identity,
    user: sender.username,
    giftId: gift.giftId,
    count: gift.count,
    name,
    ...(imageUrl ? { imageUrl } : {}),
  };
}

function removeExpiredIdentities(seen, time) {
  for (const [identity, { time: receivedAt }] of seen) {
    if (time - receivedAt <= DEDUPLICATION_TTL_MS) {
      break;
    }

    seen.delete(identity);
  }
}

function rememberGift(seen, identity, time, count) {
  seen.delete(identity);
  if (seen.size >= MAX_REMEMBERED_GIFTS) {
    const oldestIdentity = seen.keys().next().value;
    seen.delete(oldestIdentity);
  }

  seen.set(identity, { time, count });
}

/** La jarra cuenta rachas completas; audio y galleta consumen sus incrementos. */
export function createGiftNormalizer({ now = Date.now, incremental = false } = {}) {
  const seen = new Map();

  return function normalizeGift(event) {
    const gift = normalizeGiftEvent(event, incremental);

    if (!gift) {
      return null;
    }

    const time = now();
    removeExpiredIdentities(seen, time);

    if (incremental && gift.id.startsWith('streak:')) {
      const delta = gift.count - (seen.get(gift.id)?.count ?? 0);
      if (delta <= 0) {
        return null;
      }
      rememberGift(seen, gift.id, time, gift.count);
      return {
        ...gift,
        id: `${gift.id}:${gift.count}`,
        streakId: gift.id,
        count: delta,
      };
    }
    if (seen.has(gift.id)) {
      return null;
    }

    rememberGift(seen, gift.id, time, gift.count);

    return gift;
  };
}
