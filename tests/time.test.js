import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatTime } from '../assets/js/lib/time.js';

const now = new Date('2026-12-14T19:30:00Z'); // 20:30 Budapest
test('same day shows HH:MM', () => {
  assert.equal(formatTime('2026-12-14T19:14:00Z', now), '20:14');
});
test('previous day shows tegnap', () => {
  assert.equal(formatTime('2026-12-13T19:14:00Z', now), 'tegnap 20:14');
});
test('older shows full date', () => {
  assert.equal(formatTime('2026-12-10T19:14:00Z', now), '2026. 12. 10. 20:14');
});
test('uses Budapest day boundary, not UTC', () => {
  // 23:30 UTC on 13th = 00:30 on 14th in Budapest → same day
  assert.equal(formatTime('2026-12-13T23:30:00Z', now), '00:30');
});
