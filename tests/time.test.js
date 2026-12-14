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

import { dayLabel, sameDay } from '../assets/js/lib/time.js';
test('dayLabel: ma, tegnap, then a written date', () => {
  assert.equal(dayLabel('2026-12-14T08:00:00Z', now), 'ma');
  assert.equal(dayLabel('2026-12-13T08:00:00Z', now), 'tegnap');
  assert.equal(dayLabel('2026-12-10T08:00:00Z', now), '2026. december 10.');
});
test('sameDay uses Budapest days', () => {
  assert.equal(sameDay('2026-12-13T23:30:00Z', '2026-12-14T10:00:00Z'), true);
  assert.equal(sameDay('2026-12-13T22:30:00Z', '2026-12-14T10:00:00Z'), false);
});
