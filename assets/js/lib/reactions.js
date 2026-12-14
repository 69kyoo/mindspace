// The fixed reaction set; the database accepts only these.
export const EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🔥'];

export function summarizeReactions(rows, myId) {
  return EMOJI.map((emoji) => {
    const mine = rows.filter((r) => r.emoji === emoji);
    return { emoji, count: mine.length, mine: mine.some((r) => r.user_id === myId) };
  }).filter((r) => r.count > 0);
}
