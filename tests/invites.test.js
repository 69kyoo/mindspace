import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteStatus, shareText } from '../assets/js/lib/invites.js';

const now = new Date('2026-12-14T12:00:00Z');
const base = { code: 'ABCD-EFGH', expires_at: '2026-12-20T12:00:00Z', used_by_name: null, used_at: null, revoked_at: null };

test('inviteStatus: active, used (with name), revoked, expired — used wins over expiry', () => {
  assert.equal(inviteStatus(base, now).key, 'active');
  assert.deepEqual(inviteStatus({ ...base, used_by_name: 'anna', used_at: '2026-12-13T10:00:00Z' }, now),
    { key: 'used', label: 'felhasználva: anna' });
  assert.equal(inviteStatus({ ...base, revoked_at: '2026-12-13T10:00:00Z' }, now).label, 'visszavonva');
  assert.equal(inviteStatus({ ...base, expires_at: '2026-12-14T11:59:59Z' }, now).label, 'lejárt');
  assert.equal(inviteStatus({ ...base, expires_at: '2026-12-01T00:00:00Z', used_at: '2026-11-30T00:00:00Z' }, now).key, 'used');
});

test('inviteStatus: a code with no end date stays active for ever', () => {
  assert.deepEqual(inviteStatus({ ...base, expires_at: null }, new Date('2030-01-01T00:00:00Z')), { key: 'active', label: 'aktív' });
});

test('shareText is the exact Hungarian invite line', () => {
  assert.equal(shareText('ABCD-EFGH'), 'Gyere be a mindspace-be: https://mindspace.richardatkari.hu – kód: ABCD-EFGH');
});
