// Profile cards: badges earned from what a member does, and the card's look (effect, frame,
// name style, light tint, featured badges). Badges are computed by every viewer from the shared
// member stats, so nobody can wear a badge or an effect they have not earned.

export const RARITIES = ['common', 'rare', 'epic', 'legendary'];
export const RARITY_NAME = { common: 'Gyakori', rare: 'Ritka', epic: 'Epikus', legendary: 'Legendás' };
const rank = (r) => RARITIES.indexOf(r);

const DAY = 864e5;
const daysIn = (s, now) => Math.floor((now - new Date(s.joined_at)) / DAY);
const count = (key, need) => ({ need, have: (s) => s[key] ?? 0 });

// glyphs: 24×24 stroke paths
export const BADGES = [
  { id: 'founder', name: 'Alapító', rarity: 'legendary', desc: 'A tér gazdája.',
    test: (s) => s.role === 'admin', glyph: 'M4 18h16M5 18 4 8l5 4 3-6 3 6 5-4-1 10' },
  { id: 'pioneer', name: 'Úttörő', rarity: 'epic', desc: 'Az első öt között lépett be.',
    test: (s) => s.join_rank > 0 && s.join_rank <= 5, glyph: 'M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z' },
  { id: 'first-word', name: 'Első szó', rarity: 'common', desc: 'Megírta az első üzenetét.',
    ...count('messages', 1), glyph: 'M5 6h14v9h-8l-4 3v-3H5z' },
  { id: 'talker', name: 'Beszédes', rarity: 'rare', desc: '100 üzenet.',
    ...count('messages', 100), glyph: 'M3 5h11v7H8l-3 2.5V12H3zM10 15h4l3 2.5V15h4V8h-4' },
  { id: 'voice', name: 'Hangadó', rarity: 'epic', desc: '1000 üzenet.',
    ...count('messages', 1000), glyph: 'M3 12h2M7 9v6M11 5v14M15 8v8M19 10v4' },
  { id: 'legend', name: 'Legenda', rarity: 'legendary', desc: '5000 üzenet.',
    ...count('messages', 5000), glyph: 'M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2' },
  { id: 'gatekeeper', name: 'Kapunyitó', rarity: 'common', desc: 'Behívott valakit.',
    ...count('invites_used', 1), glyph: 'M12 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0zM11 11l9 9M16 16l2-2M14 18l2-2' },
  { id: 'recruiter', name: 'Toborzó', rarity: 'rare', desc: 'Öt embert hívott be.',
    ...count('invites_used', 5), glyph: 'M10.5 8a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0zM18.5 8a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0zM3 19c.5-3 2.4-5 5-5s4.5 2 5 5M11 19c.5-3 2.4-5 5-5s4.5 2 5 5' },
  { id: 'architect', name: 'Építész', rarity: 'common', desc: '25 üzenetre válaszolt.',
    ...count('replies_given', 25), glyph: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12 4 7.5M12 12v9' },
  { id: 'liked', name: 'Kedvelt', rarity: 'rare', desc: '25 reakciót kapott.',
    ...count('reactions_received', 25), glyph: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z' },
  { id: 'icon', name: 'Ikon', rarity: 'epic', desc: '250 reakciót kapott.',
    ...count('reactions_received', 250), glyph: 'M7 4h10l4 5-9 11L3 9zM3 9h18M9 4l3 16M15 4l-3 16' },
  { id: 'veteran', name: 'Veterán', rarity: 'rare', desc: '90 napja tag.',
    need: 90, have: (s, now) => daysIn(s, now), glyph: 'M6 3h12M6 21h12M7 3v2c0 3 4 5 5 7c1 2 5 4 5 7v2M17 3v2c0 3-4 5-5 7c-1 2-5 4-5 7v2' },
  { id: 'ancient', name: 'Ősi', rarity: 'epic', desc: 'Egy éve tag.',
    need: 365, have: (s, now) => daysIn(s, now), glyph: 'M7 9a3 3 0 1 0 0 6c3 0 7-6 10-6a3 3 0 1 1 0 6c-3 0-7-6-10-6z' },
];
export const badgeById = new Map(BADGES.map((b) => [b.id, b]));

const holds = (b, s, now) => (b.test ? b.test(s) : b.have(s, now) >= b.need);

// Ids of the badges these stats earn, rarest first (catalogue order within a rarity).
export function earnedBadges(stats, now = new Date()) {
  if (!stats) return [];
  return BADGES.filter((b) => holds(b, stats, now))
    .sort((a, b) => rank(b.rarity) - rank(a.rarity))
    .map((b) => b.id);
}

// { have, need } for counted badges, null for the ones you either are or are not.
export function badgeProgress(badge, stats, now = new Date()) {
  if (badge.test || !stats) return null;
  return { have: Math.min(badge.have(stats, now), badge.need), need: badge.need };
}

// Cosmetics: `unlock` is the rarity of badge needed (any badge at least that rare), or null.
export const EFFECTS = [
  { id: 'none', name: 'Csend', unlock: null },
  { id: 'scan', name: 'Röntgen', unlock: null },
  { id: 'aurora', name: 'Aurora', unlock: null },
  { id: 'stars', name: 'Csillagpor', unlock: 'common' },
  { id: 'pulse', name: 'Idegpálya', unlock: 'rare' },
  { id: 'glitch', name: 'Zavar', unlock: 'epic' },
  { id: 'halo', name: 'Napkorona', unlock: 'legendary' },
];
export const FRAMES = [
  { id: 'none', name: 'Nincs', unlock: null },
  { id: 'ring', name: 'Fénygyűrű', unlock: null },
  { id: 'orbit', name: 'Pálya', unlock: null },
  { id: 'radar', name: 'Radar', unlock: 'rare' },
  { id: 'beat', name: 'Szívverés', unlock: 'rare' },
  { id: 'eclipse', name: 'Fogyatkozás', unlock: 'epic' },
  { id: 'crown', name: 'Korona', unlock: 'legendary' },
];
export const NAME_STYLES = [
  { id: 'plain', name: 'Egyszerű', unlock: null },
  { id: 'glow', name: 'Izzó', unlock: null },
  { id: 'shimmer', name: 'Csillámló', unlock: 'rare' },
  { id: 'neon', name: 'Neon', unlock: 'epic' },
  { id: 'chrome', name: 'Króm', unlock: 'legendary' },
];
// pale light colours, never paint
export const TINTS = [
  { id: 'white', name: 'Hideg fény', light: '232 238 248', unlock: null },
  { id: 'ice', name: 'Jég', light: '190 225 255', unlock: null },
  { id: 'amber', name: 'Borostyán', light: '255 218 165', unlock: null },
  { id: 'violet', name: 'Ibolya', light: '214 196 255', unlock: null },
  { id: 'ember', name: 'Parázs', light: '255 184 172', unlock: null },
  { id: 'jade', name: 'Jáde', light: '184 242 216', unlock: null },
];

export const DEFAULT_CARD = { effect: 'scan', frame: 'ring', name: 'glow', tint: 'white', featured: [], tagline: '' };
export const TAGLINE_MAX = 40;
export const BIO_MAX = 160;
export const FEATURED_MAX = 3;

const ok = (list, v) => list.some((x) => x.id === v);

export function isUnlocked(item, earnedIds) {
  if (!item.unlock) return true;
  const need = rank(item.unlock);
  return earnedIds.some((id) => rank(badgeById.get(id)?.rarity) >= need);
}

export function unlockLabel(item) {
  return item.unlock ? `${RARITY_NAME[item.unlock]} jelvény kell hozzá` : '';
}

// What is stored: known values only (mirrors update_card in forum.sql).
export function normalizeCard(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const pick = (list, v, d) => (ok(list, v) ? v : d);
  const featured = Array.isArray(c.featured)
    ? [...new Set(c.featured.filter((id) => typeof id === 'string' && badgeById.has(id)))].slice(0, FEATURED_MAX)
    : [];
  return {
    effect: pick(EFFECTS, c.effect, DEFAULT_CARD.effect),
    frame: pick(FRAMES, c.frame, DEFAULT_CARD.frame),
    name: pick(NAME_STYLES, c.name, DEFAULT_CARD.name),
    tint: pick(TINTS, c.tint, DEFAULT_CARD.tint),
    featured,
    tagline: typeof c.tagline === 'string' ? c.tagline.trim().slice(0, TAGLINE_MAX) : '',
  };
}

// What others see: anything the owner has not unlocked falls back to the default.
export function displayCard(raw, earnedIds) {
  const c = normalizeCard(raw);
  const allowed = (list, v, d) => (isUnlocked(list.find((x) => x.id === v), earnedIds) ? v : d);
  return {
    ...c,
    effect: allowed(EFFECTS, c.effect, DEFAULT_CARD.effect),
    frame: allowed(FRAMES, c.frame, DEFAULT_CARD.frame),
    name: allowed(NAME_STYLES, c.name, DEFAULT_CARD.name),
    featured: c.featured.filter((id) => earnedIds.includes(id)),
  };
}

// Strict check of a card as sent to the server (mirrors update_card): known keys, known values.
export function isValidCard(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return false;
  const lists = { effect: EFFECTS, frame: FRAMES, name: NAME_STYLES, tint: TINTS };
  for (const [k, v] of Object.entries(c)) {
    if (lists[k]) { if (!ok(lists[k], v)) return false; }
    else if (k === 'featured') {
      if (!Array.isArray(v) || v.length > FEATURED_MAX || !v.every((id) => badgeById.has(id))) return false;
    } else if (k === 'tagline') {
      if (typeof v !== 'string' || v.length > TAGLINE_MAX) return false;
    } else return false;
  }
  return true;
}

export function validateBio(text) {
  return String(text ?? '').length > BIO_MAX ? `A bemutatkozás legfeljebb ${BIO_MAX} karakter lehet.` : '';
}

export const tintLight = (id) => (TINTS.find((t) => t.id === id) ?? TINTS[0]).light;
