import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { RequestError } from '../errors.mjs';

export function createAudioToken(secret, id, controlToken) {
  const binding = createHash('sha256').update(controlToken).digest('hex');
  return createHmac('sha256', secret)
    .update(`audio-source:\n${id}\n${binding}`)
    .digest('hex');
}

export function createControlHeaders(secret, body, timestamp = Date.now()) {
  const time = String(timestamp);
  const signature = createHmac('sha256', secret)
    .update(time + '\nPOST /control\n' + JSON.stringify(body))
    .digest('hex');
  return { 'x-live-timestamp': time, 'x-live-signature': signature };
}

export function verifyControlRequest(secret, headers, body, now = Date.now()) {
  const timestamp = headers['x-live-timestamp'];
  const signature = headers['x-live-signature'];
  if (
    !secret ||
    typeof timestamp !== 'string' ||
    !/^\d{13}$/.test(timestamp) ||
    Math.abs(now - Number(timestamp)) > 30_000 ||
    typeof signature !== 'string' ||
    !/^[a-f0-9]{64}$/.test(signature)
  ) {
    throw new RequestError('Control de servidor no autorizado.', 401);
  }
  const expected = createControlHeaders(secret, body, timestamp)['x-live-signature'];
  if (!timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'))) {
    throw new RequestError('Control de servidor no autorizado.', 401);
  }
}
