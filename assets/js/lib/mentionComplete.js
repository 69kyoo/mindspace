// @name completion in the message box (pure).
const QUERY = /(^|[^\p{L}\p{N}_-])@([\p{L}\p{N}_-]{0,20})$/u;

// The @word the caret sits at the end of, or null.
export function mentionQuery(text, caret) {
  const before = String(text ?? '').slice(0, caret);
  const m = QUERY.exec(before);
  if (!m) return null;
  const rest = String(text).slice(caret);
  if (/^[\p{L}\p{N}_-]/u.test(rest)) return null; // the caret is inside a word
  const start = caret - m[2].length - 1;
  return { start, end: caret, query: m[2] };
}

// Names that start with the query first, then names that contain it; alphabetical in each group.
export function suggestMentions(query, names, { exclude = null, max = 6 } = {}) {
  const q = String(query ?? '').toLowerCase();
  const skip = exclude?.toLowerCase();
  const byName = (a, b) => a.localeCompare(b, 'hu', { sensitivity: 'base' });
  const pool = names.filter((n) => n.toLowerCase() !== skip);
  const starts = pool.filter((n) => n.toLowerCase().startsWith(q)).sort(byName);
  const inside = q ? pool.filter((n) => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q)).sort(byName) : [];
  return [...starts, ...inside].slice(0, max);
}

export function applyMention(text, { start, end }, name) {
  const insert = `@${name} `;
  return { text: text.slice(0, start) + insert + text.slice(end), caret: start + insert.length };
}
