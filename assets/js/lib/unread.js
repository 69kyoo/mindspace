// The server's unread counts, except the room on screen: that one is being read right now.
export function serverUnread(counts, viewingRoomId) {
  const out = new Map(counts);
  if (viewingRoomId) out.set(viewingRoomId, 0);
  return out;
}
