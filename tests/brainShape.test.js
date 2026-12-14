import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateBrain } from '../assets/js/lib/brainShape.js';

const N = 6000;
const b = generateBrain(N, 7);

test('brain has correct lengths', () => {
  assert.equal(b.positions.length, 3 * N);
  assert.equal(b.colors.length, 3 * N);
  assert.equal(b.scatter.length, 3 * N);
  assert.equal(b.cluster.length, N);
});

test('all points inside bounds', () => {
  for (let i = 0; i < N; i++) {
    const [x, y, z] = [b.positions[3 * i], b.positions[3 * i + 1], b.positions[3 * i + 2]];
    assert.ok(Math.abs(x) <= 1.6 && Math.abs(y) <= 1.1 && Math.abs(z) <= 1.2, `point ${i} out: ${x},${y},${z}`);
  }
});

test('two hemispheres with a central fissure', () => {
  let left = 0, right = 0, middle = 0;
  for (let i = 0; i < N; i++) {
    const x = b.positions[3 * i], y = b.positions[3 * i + 1];
    if (x < -0.2) left++;
    if (x > 0.2) right++;
    if (Math.abs(x) < 0.05 && y > -0.4) middle++; // stem/cerebellum sit low on the midline
  }
  assert.ok(left > N * 0.3 && right > N * 0.3);
  assert.ok(middle < N * 0.03, `middle=${middle}`);
});

test('same seed gives identical positions', () => {
  assert.deepEqual(generateBrain(500, 3).positions, generateBrain(500, 3).positions);
  assert.notDeepEqual(generateBrain(500, 3).positions, generateBrain(500, 4).positions);
});

test('clusters 0..11 and colours in [0,1]', () => {
  for (const c of b.cluster) assert.ok(c >= 0 && c <= 11);
  for (const c of b.colors) assert.ok(c >= 0 && c <= 1);
});

test('scatter points lie on a 6..9 radius shell', () => {
  for (let i = 0; i < N; i++) {
    const r = Math.hypot(b.scatter[3 * i], b.scatter[3 * i + 1], b.scatter[3 * i + 2]);
    assert.ok(r >= 6 - 1e-6 && r <= 9 + 1e-6);
  }
});

test('generateSpine: deterministic column of vertebrae hanging below the brain stem', async () => {
  const { generateSpine, SPINE } = await import('../assets/js/lib/brainShape.js');
  const a = generateSpine(3000, 7);
  const b = generateSpine(3000, 7);
  assert.equal(a.positions.length, 9000);
  assert.deepEqual(a.positions, b.positions);
  let minY = Infinity, maxY = -Infinity, maxX = 0;
  for (let i = 0; i < 3000; i++) {
    const x = a.positions[3 * i], y = a.positions[3 * i + 1];
    minY = Math.min(minY, y); maxY = Math.max(maxY, y); maxX = Math.max(maxX, Math.abs(x));
  }
  assert.ok(maxY <= SPINE.top + 0.05, `starts under the stem (${maxY})`);
  assert.ok(minY <= SPINE.bottom + 0.15 && minY >= SPINE.bottom - 0.3, `reaches the bottom (${minY})`);
  assert.ok(maxX < 0.6, `stays narrow (${maxX})`);
  for (const c of a.colors) assert.ok(c >= 0 && c <= 1);
});

test('generateSpine: every vertebra gets points (no gaps in the column)', async () => {
  const { generateSpine, SPINE } = await import('../assets/js/lib/brainShape.js');
  const { vertebra } = generateSpine(3000, 7);
  const seen = new Set(vertebra.filter((v) => v !== 255));
  assert.equal(seen.size, SPINE.vertebrae);
});
