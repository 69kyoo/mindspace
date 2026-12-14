import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serverUnread } from '../assets/js/lib/unread.js';

test('serverUnread keeps the room being viewed at 0 (it was already seen)', () => {
  const m = serverUnread(new Map([['a', 3], ['b', 2]]), 'a');
  assert.deepEqual([...m], [['a', 0], ['b', 2]]);
  assert.deepEqual([...serverUnread(new Map([['b', 1]]), null)], [['b', 1]]);
});
