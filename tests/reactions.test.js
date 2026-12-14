import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EMOJI, summarizeReactions } from '../assets/js/lib/reactions.js';

test('emoji set', () => {
  assert.deepEqual(EMOJI, ['👍', '❤️', '😂', '😮', '😢', '🔥']);
});
test('summarizes in EMOJI order with counts and mine, omitting zeros', () => {
  const rows = [
    { emoji: '🔥', user_id: 'a' }, { emoji: '👍', user_id: 'b' },
    { emoji: '🔥', user_id: 'me' },
  ];
  assert.deepEqual(summarizeReactions(rows, 'me'), [
    { emoji: '👍', count: 1, mine: false },
    { emoji: '🔥', count: 2, mine: true },
  ]);
});
test('ignores unknown emoji', () => {
  assert.deepEqual(summarizeReactions([{ emoji: '💩', user_id: 'a' }], 'me'), []);
});
