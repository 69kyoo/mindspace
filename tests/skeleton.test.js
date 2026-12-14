import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSkeleton, SKELETON, PARTS } from '../assets/js/lib/skeleton.js';

const N = 12000;
const sk = generateSkeleton(N, 3);

test('generateSkeleton is deterministic and fills the buffers', () => {
  const again = generateSkeleton(N, 3);
  assert.equal(sk.positions.length, 3 * N);
  assert.deepEqual(sk.positions, again.positions);
  for (const c of sk.colors) assert.ok(c >= 0 && c <= 1);
});

test('a standing figure: skull top to feet, about 8 heads tall, symmetric', () => {
  let minY = Infinity, maxY = -Infinity, sumX = 0, maxX = 0;
  for (let i = 0; i < N; i++) {
    const x = sk.positions[3 * i], y = sk.positions[3 * i + 1];
    minY = Math.min(minY, y); maxY = Math.max(maxY, y); sumX += x; maxX = Math.max(maxX, Math.abs(x));
  }
  assert.ok(Math.abs(maxY - SKELETON.top) < 0.15, `top ${maxY}`);
  assert.ok(Math.abs(minY - SKELETON.bottom) < 0.4, `feet ${minY}`);
  assert.ok(Math.abs(sumX / N) < 0.05, `centred ${sumX / N}`);
  assert.ok(maxX < SKELETON.halfWidth, `hands within ${SKELETON.halfWidth}: ${maxX}`);
});

test('every bone group gets points', () => {
  const got = new Set(sk.part);
  for (const id of Object.values(PARTS)) assert.ok(got.has(id), `part ${id}`);
});

test('the skull surrounds the brain: no skull point inside the brain volume', () => {
  for (let i = 0; i < N; i++) {
    if (sk.part[i] !== PARTS.skull) continue;
    const x = sk.positions[3 * i], y = sk.positions[3 * i + 1], z = sk.positions[3 * i + 2];
    const inside = (x / 1.6) ** 2 + ((y - 0.08) / 1.0) ** 2 + (z / 1.2) ** 2 < 1;
    assert.ok(!inside, `skull point inside brain at ${x},${y},${z}`);
  }
});
