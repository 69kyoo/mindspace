import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMembers, filterMembers, memberCounts } from '../assets/js/lib/memberDirectory.js';

const stats = new Map([
  ['a', { user_id: 'a', role: 'admin', joined_at: '2026-12-01T00:00:00Z', messages: 10 }],
  ['b', { user_id: 'b', role: 'member', joined_at: '2026-12-02T00:00:00Z', messages: 300 }],
  ['c', { user_id: 'c', role: 'member', joined_at: '2026-12-03T00:00:00Z', messages: 3 }],
]);
const profiles = new Map([['a', { id: 'a', username: 'kyoo' }], ['b', { id: 'b', username: 'Bence' }],
  ['c', { id: 'c', username: 'anna' }], ['x', { id: 'x', username: 'zoli' }]]);
const overview = [
  { user_id: 'b', username: 'Bence', role: 'member', invited_by_name: 'kyoo', banned: false },
  { user_id: 'x', username: 'zoli', role: null, invited_by_name: 'anna', banned: true },
];

test('buildMembers: online first, then admins, then the most active; banned only from the admin view', () => {
  const rows = buildMembers({ stats, profiles, online: [{ id: 'c' }] });
  assert.deepEqual(rows.map((r) => r.username), ['anna', 'kyoo', 'Bence']);
  assert.deepEqual(rows.map((r) => r.online), [true, false, false]);
  const all = buildMembers({ stats, profiles, online: [], overview });
  assert.deepEqual(all.map((r) => r.username), ['kyoo', 'Bence', 'anna', 'zoli']);
  assert.equal(all.find((r) => r.id === 'b').invited_by_name, 'kyoo');
  assert.deepEqual(all.find((r) => r.id === 'x'), { id: 'x', username: 'zoli', role: null, joined_at: null, messages: 0,
    online: false, banned: true, invited_by_name: 'anna' });
});

test('filterMembers by tab and by name, case-insensitively; counts per tab', () => {
  const rows = buildMembers({ stats, profiles, online: [{ id: 'b' }], overview });
  assert.deepEqual(filterMembers(rows, { filter: 'all' }).map((r) => r.id), ['b', 'a', 'c']);
  assert.deepEqual(filterMembers(rows, { filter: 'online' }).map((r) => r.id), ['b']);
  assert.deepEqual(filterMembers(rows, { filter: 'admins' }).map((r) => r.id), ['a']);
  assert.deepEqual(filterMembers(rows, { filter: 'banned' }).map((r) => r.id), ['x']);
  assert.deepEqual(filterMembers(rows, { filter: 'all', query: ' BEN ' }).map((r) => r.id), ['b']);
  assert.deepEqual(memberCounts(rows), { all: 3, online: 1, admins: 1, banned: 1 });
});
