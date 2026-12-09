import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  cancelVoiceSynthesis,
  liveVoiceQueueKey,
} from '../../../../features/chat-voice/synthesis-queue';
import { isLinkId } from '../../../../features/live/links';

const headers = { 'Cache-Control': 'no-store' };

function authorized(request: Request, body: string) {
  const timestamp = request.headers.get('x-live-timestamp') ?? '';
  const signature = request.headers.get('x-live-signature') ?? '';
  const secret = process.env.LIVE_CONTROL_SECRET?.trim() ?? '';
  if (!/^\d{13}$/.test(timestamp) || !/^[a-f0-9]{64}$/.test(signature)) return false;
  if (Math.abs(Date.now() - Number(timestamp)) > 30_000 || !/^[a-f0-9]{64}$/.test(secret))
    return false;
  const expected = createHmac('sha256', secret)
    .update(timestamp + '\nPOST /api/internal/live-ended\n' + body)
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}

export async function POST(request: Request) {
  const body = await request.text();
  if (!authorized(request, body)) return new Response(null, { status: 401, headers });
  let sessionId: unknown;
  let attemptId: unknown;
  try {
    ({ sessionId, attemptId } = JSON.parse(body));
  } catch {
    return new Response(null, { status: 400, headers });
  }
  if (!isLinkId(sessionId) || !isLinkId(attemptId))
    return new Response(null, { status: 400, headers });
  cancelVoiceSynthesis(liveVoiceQueueKey(sessionId, attemptId));
  return new Response(null, { status: 204, headers });
}
