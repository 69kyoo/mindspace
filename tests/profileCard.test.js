import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BADGES, EFFECTS, FRAMES, NAME_STYLES, TINTS, RARITIES, DEFAULT_CARD,
  earnedBadges, badgeProgress, isUnlocked, normalizeCard, displayCard, validateBio, unlockLabel,
} from '../assets/js/lib/profileCard.js';

const NOW = new Date('2026-12-15T12:00:00Z');
const base = { role: 'member', joined_at: '2026-12-01T10:00:00Z', join_rank: 9, messages: 0, reactions_received: 0, invites_used: 0, replies_given: 0 };
const ids = (stats) => earnedBadges({ ...base, ...stats }, NOW);

test('badge ids are unique and every badge has a name, a rarity and a glyph', () => {
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
  for (const b of BADGES) {
    assert.ok(b.name && b.desc && b.glyph, b.id);
    assert.ok(RARITIES.includes(b.rarity), b.id);
  }
});

test('a fresh member has no badges', () => {
  assert.deepEqual(ids({}), []);
});

test('message milestones stack: 1, 100, 1000, 5000', () => {
  assert.deepEqual(ids({ messages: 1 }), ['first-word']);
  assert.deepEqual(ids({ messages: 100 }).sort(), ['first-word', 'talker']);
  assert.ok(ids({ messages: 5000 }).includes('legend'));
  assert.ok(!ids({ messages: 999 }).includes('voice'));
});

test('founder for admins, pioneer for the first five, invites, rooms, reactions', () => {
  assert.ok(ids({ role: 'admin' }).includes('founder'));
  assert.ok(ids({ join_rank: 5 }).includes('pioneer'));
  assert.ok(!ids({ join_rank: 6 }).includes('pioneer'));
  assert.deepEqual(ids({ invites_used: 5 }).sort(), ['gatekeeper', 'recruiter']);
  assert.deepEqual(ids({ replies_given: 24 }), []);
  assert.deepEqual(ids({ replies_given: 25 }), ['architect']);
  assert.deepEqual(ids({ reactions_received: 250 }).sort(), ['icon', 'liked']);
});

test('veteran after 90 days, ancient after a year', () => {
  assert.deepEqual(ids({ joined_at: '2026-09-15T12:00:00Z' }), ['veteran']);
  assert.deepEqual(ids({ joined_at: '2025-12-01T12:00:00Z' }).sort(), ['ancient', 'veteran']);
  assert.deepEqual(ids({ joined_at: '2026-09-17T12:00:00Z' }), []);
});

test('earned badges come rarest first', () => {
  const got = ids({ role: 'admin', messages: 120, join_rank: 1 });
  assert.deepEqual(got, ['founder', 'pioneer', 'talker', 'first-word']);
});

test('badgeProgress reports how far a member is from a badge', () => {
  const talker = BADGES.find((b) => b.id === 'talker');
  assert.deepEqual(badgeProgress(talker, { ...base, messages: 40 }, NOW), { have: 40, need: 100 });
  assert.deepEqual(badgeProgress(talker, { ...base, messages: 400 }, NOW), { have: 100, need: 100 });
  const founder = BADGES.find((b) => b.id === 'founder');
  assert.equal(badgeProgress(founder, base, NOW), null);
});

test('effects, frames and name styles unlock by the rarest badge held; tints are all free', () => {
  const halo = EFFECTS.find((e) => e.id === 'halo');
  assert.equal(isUnlocked(halo, []), false);
  assert.equal(isUnlocked(halo, ['talker']), false);
  assert.equal(isUnlocked(halo, ['founder']), true);
  const stars = EFFECTS.find((e) => e.id === 'stars');
  assert.equal(isUnlocked(stars, []), false);
  assert.equal(isUnlocked(stars, ['first-word']), true);
  for (const list of [EFFECTS, FRAMES, NAME_STYLES]) assert.ok(list.some((x) => isUnlocked(x, [])), 'something free');
  assert.ok(TINTS.every((t) => isUnlocked(t, [])));
  assert.equal(unlockLabel(halo), 'Legendás jelvény kell hozzá');
  assert.equal(unlockLabel(EFFECTS[0]), '');
});

test('normalizeCard keeps known values, drops the rest, caps featured at 3', () => {
  assert.deepEqual(normalizeCard(null), DEFAULT_CARD);
  assert.deepEqual(normalizeCard({ effect: 'nope', frame: 'orbit', name: 42, tint: 'ice', junk: 1 }),
    { ...DEFAULT_CARD, frame: 'orbit', tint: 'ice' });
  const c = normalizeCard({ featured: ['talker', 'x', 'talker', 'founder', 'legend', 'icon'], tagline: '  szia  ' });
  assert.deepEqual(c.featured, ['talker', 'founder', 'legend']);
  assert.equal(c.tagline, 'szia');
  assert.equal(normalizeCard({ tagline: 'x'.repeat(41) }).tagline, 'x'.repeat(40));
});

test('displayCard falls back for what the owner has not unlocked and shows only earned featured badges', () => {
  const card = { ...DEFAULT_CARD, effect: 'halo', frame: 'ring', name: 'chrome', featured: ['founder', 'talker'] };
  const shown = displayCard(card, ['talker']);
  assert.equal(shown.effect, DEFAULT_CARD.effect);
  assert.equal(shown.frame, 'ring');
  assert.equal(shown.name, DEFAULT_CARD.name);
  assert.deepEqual(shown.featured, ['talker']);
  assert.deepEqual(displayCard(card, ['founder']).featured, ['founder']);
});

test('validateBio: up to 160 characters', () => {
  assert.equal(validateBio('helló'), '');
  assert.equal(validateBio('x'.repeat(160)), '');
  assert.match(validateBio('x'.repeat(161)), /160/);
});

test('the database accepts exactly the same ids as the app', () => {
  const sql = readFileSync(new URL('../supabase/forum.sql', import.meta.url), 'utf8');
  const list = (name) => {
    const m = sql.match(new RegExp(`${name} text\\[\\] := array\\[([^\\]]*)\\]`));
    assert.ok(m, `${name} list in forum.sql`);
    return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort();
  };
  assert.deepEqual(list('effects'), EFFECTS.map((e) => e.id).sort());
  assert.deepEqual(list('frames'), FRAMES.map((e) => e.id).sort());
  assert.deepEqual(list('names'), NAME_STYLES.map((e) => e.id).sort());
  assert.deepEqual(list('tints'), TINTS.map((e) => e.id).sort());
  assert.deepEqual(list('badges'), BADGES.map((e) => e.id).sort());
});
