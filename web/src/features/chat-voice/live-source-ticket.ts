import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  isPjTraceId,
  fishVoicePrefix,
  getFishVoice,
} from '../../../public/shared/chat-voices.mjs';
import { getSpokenText } from './comments';

const used = new Map<string, number>();
const lastPlayed = new Map<string, number>();

type TicketResult =
  | { traceId: string; text: string; referenceId: string }
  | {
      traceId: string;
      reason: 'expired' | 'invalid-text' | 'replayed' | 'cooldown' | 'busy';
    };

export function redeemLivePjTicket(session: string, ticket: string): TicketResult | null {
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
    const [issued, traceId, comment] = data;
    if (!isPjTraceId(traceId) || !Number.isSafeInteger(issued) || issued > now)
      return null;
    if (now - issued >= 30_000) return { traceId, reason: 'expired' };
    const match = typeof comment === 'string' && fishVoicePrefix.exec(comment);
    if (!match)
      return { traceId, reason: 'invalid-text' };
    const spoken = getSpokenText(
      comment.replace(fishVoicePrefix, '!voz '),
      'command',
    );
    if (!spoken) return { traceId, reason: 'invalid-text' };
    for (const [key, expires] of used) if (expires <= now) used.delete(key);
    for (const [key, expires] of lastPlayed) if (expires <= now) lastPlayed.delete(key);
    if (used.has(signature)) return { traceId, reason: 'replayed' };
    if (lastPlayed.has(session)) return { traceId, reason: 'cooldown' };
    if (used.size >= 1024) return { traceId, reason: 'busy' };
    used.set(signature, issued + 30_000);
    lastPlayed.set(session, now + 8_000);
    const voice = getFishVoice(match[1]);
    return { traceId, text: spoken, referenceId: voice.referenceId };
  } catch {
    return null;
  }
}
