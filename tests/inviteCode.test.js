import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeInviteCode } from '../assets/js/lib/inviteCode.js';

test('normalizes spacing, case and dashes', () => {
  assert.equal(normalizeInviteCode(' abcd efgh '), 'ABCD-EFGH');
  assert.equal(normalizeInviteCode('abcd-efgh'), 'ABCD-EFGH');
});
test('rejects wrong length', () => {
  assert.equal(normalizeInviteCode('ABCD-EFG'), null);
  assert.equal(normalizeInviteCode('ABCDEFGHJ'), null);
  assert.equal(normalizeInviteCode(''), null);
});
test('rejects characters outside the alphabet (I, L, O, 0, 1)', () => {
  assert.equal(normalizeInviteCode('ABCD-EFG1'), null);
  assert.equal(normalizeInviteCode('ABCD-EFGO'), null);
  assert.equal(normalizeInviteCode('ÁBCD-EFGH'), null);
});
test('accepts digits 2-9', () => {
  assert.equal(normalizeInviteCode('2345 6789'), '2345-6789');
});
