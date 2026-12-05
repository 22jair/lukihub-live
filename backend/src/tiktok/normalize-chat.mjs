import { readViewerAudience } from './viewer-audience.mjs';

export function normalizeChatComment(message) {
  const username =
    message?.user?.uniqueId || message?.user?.displayId || message?.uniqueId;
  const text = message?.content || message?.comment;
  if (
    typeof username !== 'string' ||
    !/^[a-zA-Z0-9_.]{1,32}$/.test(username) ||
    typeof text !== 'string' ||
    text.length > 500 ||
    !text.trim()
  ) {
    return null;
  }

  const roomId = String(message.common?.roomId ?? message.roomId ?? '');
  return {
    roomId: /^[1-9]\d{0,29}$/.test(roomId) ? roomId : '',
    audience: readViewerAudience(message),
    event: { type: 'chat-comment', username: username.toLowerCase(), text: text.trim() },
  };
}
