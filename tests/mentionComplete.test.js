import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mentionQuery, suggestMentions, applyMention } from '../assets/js/lib/mentionComplete.js';

test('mentionQuery finds the @word the caret is in, only at a word start', () => {
  assert.deepEqual(mentionQuery('szia @be', 8), { start: 5, end: 8, query: 'be' });
  assert.deepEqual(mentionQuery('@', 1), { start: 0, end: 1, query: '' });
  assert.deepEqual(mentionQuery('@Ánna', 5), { start: 0, end: 5, query: 'Ánna' });
  assert.equal(mentionQuery('mail@be', 7), null);
  assert.equal(mentionQuery('szia @be ott', 12), null);
  assert.equal(mentionQuery('szia @be ott', 3), null);
});

test('suggestMentions: prefix matches first, then the rest, without me, at most max', () => {
  const names = ['bence', 'anna', 'kyoo', 'Benedek', 'abel'];
  assert.deepEqual(suggestMentions('be', names, { exclude: 'kyoo' }), ['bence', 'Benedek', 'abel']);
  assert.deepEqual(suggestMentions('', names, { exclude: 'kyoo', max: 2 }), ['abel', 'anna']);
  assert.deepEqual(suggestMentions('ky', names, { exclude: 'kyoo' }), []);
});

test('applyMention swaps the partial word for the full name and a space, caret after it', () => {
  assert.deepEqual(applyMention('szia @be, mi van', { start: 5, end: 8 }, 'bence'),
    { text: 'szia @bence , mi van', caret: 12 });
  assert.deepEqual(applyMention('@', { start: 0, end: 1 }, 'anna'), { text: '@anna ', caret: 6 });
});
