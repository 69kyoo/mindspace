import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorFor } from '../assets/js/lib/colors.js';

test('same id → same colour, as an rgb() string', () => {
  assert.equal(colorFor('abc'), colorFor('abc'));
  assert.match(colorFor('abc'), /^rgb\(\d{1,3} \d{1,3} \d{1,3}\)$/);
});
test('never the palette white (reserved for text)', () => {
  for (let i = 0; i < 200; i++) assert.notEqual(colorFor('id-' + i), 'rgb(235 235 250)');
});
test('ids spread over several colours', () => {
  const seen = new Set(Array.from({ length: 50 }, (_, i) => colorFor('user-' + i)));
  assert.ok(seen.size >= 6);
});
