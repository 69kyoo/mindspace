import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savePendingInvite, takePendingInvite } from '../assets/js/lib/pendingInvite.js';

function fakeStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

test('round-trips a code under mindspace.pendingInvite', () => {
  const s = fakeStorage();
  savePendingInvite(s, 'ABCD-EFGH');
  assert.ok(s.m.has('mindspace.pendingInvite'));
  assert.equal(takePendingInvite(s), 'ABCD-EFGH');
});
test('take removes it', () => {
  const s = fakeStorage();
  savePendingInvite(s, 'ABCD-EFGH');
  takePendingInvite(s);
  assert.equal(takePendingInvite(s), null);
});
test('entries older than 7 days are ignored', () => {
  const s = fakeStorage();
  s.setItem('mindspace.pendingInvite', JSON.stringify({ code: 'ABCD-EFGH', at: Date.now() - 8 * 864e5 }));
  assert.equal(takePendingInvite(s), null);
});
test('garbage is ignored', () => {
  const s = fakeStorage();
  s.setItem('mindspace.pendingInvite', '{nope');
  assert.equal(takePendingInvite(s), null);
});
test('storage that throws (private mode) does not break', () => {
  const s = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() {} };
  assert.doesNotThrow(() => savePendingInvite(s, 'ABCD-EFGH'));
  assert.equal(takePendingInvite(s), null);
});
