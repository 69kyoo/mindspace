import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateUpload } from '../assets/js/lib/upload.js';

test('accepts a 1 MB png', () => {
  assert.equal(validateUpload({ type: 'image/png', size: 1024 * 1024 }), null);
});
test('rejects non-images', () => {
  assert.equal(validateUpload({ type: 'application/pdf', size: 10 }), 'Csak kép küldhető (PNG, JPG, GIF, WEBP).');
  assert.equal(validateUpload({ type: 'image/svg+xml', size: 10 }), 'Csak kép küldhető (PNG, JPG, GIF, WEBP).');
});
test('rejects over 5 MB', () => {
  assert.equal(validateUpload({ type: 'image/jpeg', size: 6 * 1024 * 1024 }), 'A kép legfeljebb 5 MB lehet.');
});
