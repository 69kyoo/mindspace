import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorFor } from '../assets/js/lib/colors.js';

const rgb = (s) => s.match(/^rgb\((\d{1,3}) (\d{1,3}) (\d{1,3})\)$/).slice(1).map(Number);

test('same id → same tone, as an rgb() string', () => {
  assert.equal(colorFor('abc'), colorFor('abc'));
  assert.match(colorFor('abc'), /^rgb\(\d{1,3} \d{1,3} \d{1,3}\)$/);
});
test('monochrome: every tone is a cool grey, light enough to read on black', () => {
  for (let i = 0; i < 200; i++) {
    const [r, g, b] = rgb(colorFor('id-' + i));
    assert.ok(Math.max(r, g, b) - Math.min(r, g, b) <= 16, `not grey: ${r} ${g} ${b}`);
    assert.ok(b >= r, `cool, not warm: ${r} ${g} ${b}`);
    assert.ok(Math.min(r, g, b) >= 120, `too dark: ${r} ${g} ${b}`);
  }
});
test('ids spread over several levels of light', () => {
  const seen = new Set(Array.from({ length: 50 }, (_, i) => colorFor('user-' + i)));
  assert.ok(seen.size >= 5);
});
