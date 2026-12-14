import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage, mentions } from '../assets/js/lib/messageText.js';

test('splits text, known mentions and links', () => {
  assert.deepEqual(parseMessage('szia @Bence nézd https://x.hu', ['bence']), [
    { type: 'text', value: 'szia ' },
    { type: 'mention', value: 'Bence' },
    { type: 'text', value: ' nézd ' },
    { type: 'link', value: 'https://x.hu' },
  ]);
});
test('unknown @name stays text', () => {
  assert.deepEqual(parseMessage('hé @nobody', ['bence']), [{ type: 'text', value: 'hé @nobody' }]);
});
test('accented usernames are mentions', () => {
  assert.deepEqual(parseMessage('@Ákos!', ['ákos']), [
    { type: 'mention', value: 'Ákos' }, { type: 'text', value: '!' },
  ]);
});
test('trailing punctuation is not part of a link', () => {
  assert.deepEqual(parseMessage('ide: https://x.hu/a.', []), [
    { type: 'text', value: 'ide: ' }, { type: 'link', value: 'https://x.hu/a' }, { type: 'text', value: '.' },
  ]);
});
test('javascript: is never a link', () => {
  assert.deepEqual(parseMessage('javascript:alert(1)', []), [{ type: 'text', value: 'javascript:alert(1)' }]);
});
test('empty text gives empty list', () => {
  assert.deepEqual(parseMessage('', []), []);
});
test('mentions() is case-insensitive and whole-word', () => {
  assert.equal(mentions('na @KYOO gyere', 'kyoo'), true);
  assert.equal(mentions('na @kyoo2 gyere', 'kyoo'), false);
  assert.equal(mentions('kyoo gyere', 'kyoo'), false);
});
