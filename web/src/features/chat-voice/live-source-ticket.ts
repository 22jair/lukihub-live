import { createHmac, timingSafeEqual } from 'node:crypto';
import { paisanaJacintaPrefix } from '../../../public/shared/chat-voices.mjs';
import { getSpokenText } from './comments';

const used = new Map<string, number>();
const lastPlayed = new Map<string, number>();

export function redeemLivePjTicket(session: string, ticket: string) {
  const secret = process.env.LIVE_CONTROL_SECRET ?? '';
  if (!/^[a-f0-9]{64}$/.test(secret) || ticket.length > 2400) return null;
  const [payload, signature, extra] = ticket.split('.');
  if (
    extra !== undefined ||
    !/^[\w-]+$/.test(payload) ||
    !/^[a-f0-9]{64}$/.test(signature ?? '')
  ) {
    return null;
  }
  const expected = createHmac('sha256', secret)
    .update(`pj-live:\n${session}\n${payload}`)
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return null;
  const now = Date.now();
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!Array.isArray(data)) return null;
    const [issued, , comment] = data;
    if (
      !Number.isSafeInteger(issued) ||
      issued > now ||
      now - issued >= 30_000 ||
      typeof comment !== 'string' ||
      !paisanaJacintaPrefix.test(comment)
    )
      return null;
    const spoken = getSpokenText(
      comment.replace(paisanaJacintaPrefix, '!voz '),
      'command',
    );
    if (!spoken) return null;
    for (const [key, expires] of used) if (expires <= now) used.delete(key);
    for (const [key, expires] of lastPlayed) if (expires <= now) lastPlayed.delete(key);
    if (used.size >= 1024 || used.has(signature) || lastPlayed.has(session)) return null;
    used.set(signature, issued + 30_000);
    lastPlayed.set(session, now + 8_000);
    return spoken;
  } catch {
    return null;
  }
}
