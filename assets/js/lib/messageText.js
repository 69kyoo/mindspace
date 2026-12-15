// Turns a message body into tokens the UI renders safely (never as HTML).
const NAME = '[\\p{L}\\p{N}_-]';
const TOKEN = new RegExp(`(?<![\\p{L}\\p{N}_-])@(${NAME}+)|https?:\\/\\/[^\\s<>"]+`, 'gu');
const TRAILING = /[.,;:!?)\]}'"]+$/u;

export function parseMessage(text, knownUsernames) {
  const known = new Set(knownUsernames.map((n) => n.toLowerCase()));
  const out = [];
  const push = (type, value) => {
    if (!value) return;
    const last = out[out.length - 1];
    if (type === 'text' && last?.type === 'text') last.value += value;
    else out.push({ type, value });
  };
  let at = 0;
  for (const m of String(text ?? '').matchAll(TOKEN)) {
    push('text', text.slice(at, m.index));
    if (m[1] !== undefined) {
      push(known.has(m[1].toLowerCase()) ? 'mention' : 'text', known.has(m[1].toLowerCase()) ? m[1] : m[0]);
      at = m.index + m[0].length;
    } else {
      const link = m[0].replace(TRAILING, '');
      push('link', link);
      at = m.index + link.length;
    }
  }
  push('text', String(text ?? '').slice(at));
  return out;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function mentions(text, username) {
  if (!username) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}_-])@${escape(username)}(?!${NAME})`, 'iu').test(text ?? '');
}

// One line of the message a reply answers.
export function replySnippet(msg, max = 90) {
  if (!msg) return 'Az üzenet már nem érhető el';
  if (msg.deleted) return 'Törölt üzenet';
  const text = String(msg.body ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return msg.image_path ? 'Kép' : '';
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
