import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateRoomName } from '../assets/js/lib/roomName.js';

test('accepts normal names', () => {
  assert.equal(validateRoomName('zene'), null);
  assert.equal(validateRoomName(' Szombati meccs '), null);
  assert.equal(validateRoomName('játék_2'), null);
});
test('length 2–24 after trim', () => {
  assert.equal(validateRoomName(' a '), 'A szoba neve 2–24 karakter legyen.');
  assert.equal(validateRoomName('x'.repeat(25)), 'A szoba neve 2–24 karakter legyen.');
});
test('charset', () => {
  assert.equal(validateRoomName('zene!'), 'Csak betűk, számok, szóköz, _ és - használható.');
});
