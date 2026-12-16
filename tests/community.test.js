import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBus, presenceChange } from '../assets/js/lib/events.js';
import { createGovernor, LEVELS, startLevel } from '../assets/js/lib/quality.js';
import { tell } from '../assets/js/lib/anatomy.js';
import { needsPassword } from '../assets/js/lib/validation.js';
import { createFakeApi } from '../assets/js/forum/fakeApi.js';

test('the bus reaches every listener, even after one fails, until it leaves', (t) => {
  t.mock.method(console, 'error', () => {});
  const bus = createBus(), got = [];
  bus.on('message', () => { throw new Error('boom'); });
  const off = bus.on('message', (d) => got.push(d));
  bus.emit('message', 1); off(); bus.emit('message', 2); bus.emit('nobody', 3);
  assert.deepEqual(got, [1]);
});

test('presence: who came and who went', () => {
  const u = (id) => ({ id });
  const c = presenceChange([u('a'), u('b')], [u('b'), u('c')]);
  assert.deepEqual([c.joined.map((x) => x.id), c.left.map((x) => x.id), c.count], [['c'], ['a'], 2]);
});

test('quality: weaker devices start lower', () => {
  assert.equal(startLevel({ width: 1440, deviceMemory: 8, cores: 8 }), 1);
  assert.equal(startLevel({ width: 1440, deviceMemory: 4, cores: 8 }), 2);
  assert.equal(startLevel({ width: 390, coarse: true }), 3);
  assert.equal(startLevel({ width: 1440, saveData: true }), 4);
});

test('quality: slow frames step down, and a level that was too slow is never tried again', () => {
  const g = createGovernor({ level: 1 });
  const run = (ms, n) => { for (let i = 0; i < n; i++) g.frame(ms); };
  run(6, 450); assert.equal(g.level, 1);
  run(30, 45); assert.equal(g.level, 2);
  run(2, 4000); assert.equal(g.level, 2);
  run(1000, 500); assert.equal(g.level, 2, 'a hidden tab is not a slow device');
  run(40, 45 * 20); assert.equal(g.level, LEVELS.length - 1);
});

const snapshot = (over = {}) => ({
  me: { id: 'a', username: 'anna' }, messages: [], reactions: new Map(), pins: [], online: [], typing: [], isAdmin: false, log: [],
  profiles: new Map([['a', { username: 'anna' }], ['b', { username: 'bence' }]]), now: new Date('2026-12-16T12:00:00'), ...over,
});

test('regions tell only what is really there', () => {
  const empty = snapshot();
  for (const s of ['pins', 'today', 'replies', 'reactions', 'mentions', 'latest', 'images', 'favourite', 'oldest', 'activity', 'typing']) {
    const t = tell(s, empty);
    assert.ok(t.text, s); assert.ok(!t.items?.length, s);
  }
  const msg = (id, user_id, body, o = {}) => ({ id, user_id, body, created_at: '2026-12-16T09:00:00', ...o });
  const full = snapshot({
    messages: [msg(1, 'b', 'helló @Anna', { created_at: '2026-12-10T09:00:00' }), msg(2, 'a', 'szia', { reply_to: 1 }), msg(3, 'b', '', { deleted: true })],
    reactions: new Map([[2, [{ emoji: '🔥' }, { emoji: '🔥' }]]]),
  });
  assert.match(tell('today', full).text, /^Ma 1 /);
  assert.deepEqual(tell('mentions', full).items.map((i) => i.act.id), [1]);
  assert.deepEqual(tell('favourite', full).items.map((i) => i.act.id), [2]);
  assert.match(tell('reactions', full).text, /2 reakció.*🔥 2/);
  assert.equal(tell('nothing', full), null);
});

test('only accounts that never had a password are asked for one', () => {
  assert.equal(needsPassword({ app_metadata: { provider: 'email', providers: ['email'] } }), false);
  assert.equal(needsPassword({ app_metadata: { provider: 'email', providers: ['email', 'discord'] } }), false);
  assert.equal(needsPassword({ app_metadata: { provider: 'discord', providers: ['discord'] } }), true);
  assert.equal(needsPassword({ app_metadata: { provider: 'discord' } }), true);
  assert.equal(needsPassword({ app_metadata: { providers: ['discord'] }, user_metadata: { has_password: true } }), false);
  assert.equal(needsPassword(null), false);
});

test('setting a password settles it', async () => {
  const api = createFakeApi({ password: false });
  assert.equal((await api.account()).needsPassword, true);
  await assert.rejects(api.setPassword('short'), { code: 'weak_password' });
  await api.setPassword('long enough');
  assert.equal((await api.account()).needsPassword, false);
});
