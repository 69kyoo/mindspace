import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeMessage, removeMessage, replyCounts } from '../assets/js/lib/messageList.js';

const m = (id, extra = {}) => ({ id, body: 'm' + id, parent_id: null, ...extra });

test('inserts out-of-order ids sorted', () => {
  let l = [];
  for (const id of [5, 2, 9, 1]) l = mergeMessage(l, m(id));
  assert.deepEqual(l.map((x) => x.id), [1, 2, 5, 9]);
});
test('same id replaces (edited body wins), never duplicates', () => {
  let l = [m(1), m(2)];
  l = mergeMessage(l, m(2, { body: 'edited' }));
  assert.equal(l.length, 2);
  assert.equal(l[1].body, 'edited');
});
test('does not mutate the input', () => {
  const l = [m(1)];
  mergeMessage(l, m(2));
  assert.equal(l.length, 1);
});
test('merging an older page in front keeps order', () => {
  let l = [m(51), m(52)];
  for (const x of [m(49), m(50)]) l = mergeMessage(l, x);
  assert.deepEqual(l.map((x) => x.id), [49, 50, 51, 52]);
});
test('removeMessage drops by id', () => {
  assert.deepEqual(removeMessage([m(1), m(2)], 1).map((x) => x.id), [2]);
});
test('replyCounts counts per parent including deleted', () => {
  const c = replyCounts([m(1), m(2, { parent_id: 1 }), m(3, { parent_id: 1, deleted: true }), m(4, { parent_id: 2 })]);
  assert.equal(c.get(1), 2);
  assert.equal(c.get(2), 1);
  assert.equal(c.get(4), undefined);
});

test('resyncLatest merges when the fresh page overlaps the list', async () => {
  const { resyncLatest } = await import('../assets/js/lib/messageList.js');
  const cur = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const r = resyncLatest(cur, [{ id: 3 }, { id: 4 }]);
  assert.deepEqual([r.list.map((m) => m.id), r.gap], [[1, 2, 3, 4], false]);
});

test('resyncLatest replaces the list when messages were missed in between (gap)', async () => {
  const { resyncLatest } = await import('../assets/js/lib/messageList.js');
  const cur = [{ id: 1 }, { id: 2 }];
  const r = resyncLatest(cur, [{ id: 31 }, { id: 32 }]);
  assert.deepEqual([r.list.map((m) => m.id), r.gap], [[31, 32], true]);
  assert.deepEqual(resyncLatest(cur, []).list.map((m) => m.id), [1, 2]);
});
