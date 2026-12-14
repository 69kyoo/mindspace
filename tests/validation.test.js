import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateUsername, validateEmail, validatePassword } from '../assets/js/lib/validation.js';

test('username ok', () => {
  assert.equal(validateUsername('Kyoo_69'), null);
  assert.equal(validateUsername('Árvíztűrő'), null);
});
test('username too short/long/bad chars', () => {
  assert.match(validateUsername('ab'), /3/);
  assert.match(validateUsername('a'.repeat(21)), /20/);
  assert.ok(validateUsername('has space'));
  assert.ok(validateUsername('x@y!'));
});
test('email', () => {
  assert.equal(validateEmail('a@b.hu'), null);
  assert.ok(validateEmail('nope'));
  assert.ok(validateEmail(''));
});
test('password min 8', () => {
  assert.ok(validatePassword('1234567'));
  assert.equal(validatePassword('12345678'), null);
});
