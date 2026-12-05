export type ReadingMode = 'command' | 'all';

export interface ChatComment {
  type: 'chat-comment';
  username: string;
  text: string;
}

export function parseChatComment(value: unknown): ChatComment | null {
  if (!value || typeof value !== 'object') return null;
  const { type, username, text } = value as Record<string, unknown>;
  if (
    type !== 'chat-comment' ||
    typeof username !== 'string' ||
    !/^[a-z0-9_.]{1,32}$/.test(username) ||
    typeof text !== 'string' ||
    text.length > 500
  ) {
    return null;
  }
  return { type, username, text };
}

const voiceCommand = /^!voz(?:\s+|$)/i;
const link = /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|gg|io|pe)\b/i;

export function getSpokenText(comment: string, mode: ReadingMode) {
  let text = comment.replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim();
  const requested = voiceCommand.test(text);
  if (requested) text = text.replace(voiceCommand, '');
  if ((mode === 'command' && !requested) || /^[!/]/.test(text) || link.test(text)) {
    return '';
  }
  if (!/[\p{L}\p{N}]/u.test(text)) return '';
  return Array.from(text.replace(/\s+/g, ' ')).slice(0, 140).join('');
}
