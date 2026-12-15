import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSkeleton, brainInSkull, SKELETON, PARTS } from '../assets/js/lib/skeleton.js';
import { generateBrain } from '../assets/js/lib/brainShape.js';

const N = 14000;
const t0 = performance.now();
const sk = generateSkeleton(N, 3);
const elapsed = performance.now() - t0;
const at = (i) => [sk.positions[3 * i], sk.positions[3 * i + 1], sk.positions[3 * i + 2]];

test('generateSkeleton is deterministic, fills every buffer and is quick', () => {
  const again = generateSkeleton(N, 3);
  assert.equal(sk.positions.length, 3 * N);
  assert.equal(sk.normals.length, 3 * N);
  assert.equal(sk.scatter.length, 3 * N);
  assert.equal(sk.part.length, N);
  assert.equal(sk.shade.length, N);
  assert.equal(sk.path.length, N);
  assert.deepEqual(sk.positions, again.positions);
  assert.ok(elapsed < 2500, `took ${Math.round(elapsed)} ms`);
});

test('a standing life-size figure: skull top to the soles, centred, hands within the half width', () => {
  let minY = Infinity, maxY = -Infinity, sumX = 0, maxX = 0;
  for (let i = 0; i < N; i++) {
    const [x, y] = at(i);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y); sumX += x; maxX = Math.max(maxX, Math.abs(x));
  }
  assert.ok(Math.abs(maxY - SKELETON.top) < 0.12, `top ${maxY} vs ${SKELETON.top}`);
  assert.ok(Math.abs(minY - SKELETON.bottom) < 0.3, `soles ${minY} vs ${SKELETON.bottom}`);
  const cm = (SKELETON.top - SKELETON.bottom) / SKELETON.cm;
  assert.ok(cm > 165 && cm < 185, `height ${cm} cm`);
  assert.ok(Math.abs(sumX / N) < 0.05, `centred ${sumX / N}`);
  assert.ok(maxX < SKELETON.halfWidth, `within ${SKELETON.halfWidth}: ${maxX}`);
});

test('left and right halves mirror each other', () => {
  let l = 0, r = 0;
  for (let i = 0; i < N; i++) { const x = at(i)[0]; if (x < -0.05) l++; else if (x > 0.05) r++; }
  assert.ok(Math.abs(l - r) / (l + r) < 0.08, `${l} vs ${r}`);
});

test('every bone group and the nerves get points', () => {
  const got = new Set(sk.part);
  for (const [name, id] of Object.entries(PARTS)) assert.ok(got.has(id), `part ${name}`);
});

test('surface normals are unit length', () => {
  for (let i = 0; i < N; i += 7) {
    const l = Math.hypot(sk.normals[3 * i], sk.normals[3 * i + 1], sk.normals[3 * i + 2]);
    assert.ok(Math.abs(l - 1) < 1e-3, `normal ${i}: ${l}`);
  }
});

test('nerves carry a path length from the brain down to fingers and toes; bones carry none', () => {
  let maxPath = 0, lowest = Infinity;
  for (let i = 0; i < N; i++) {
    if (sk.part[i] === PARTS.nerves) {
      assert.ok(sk.path[i] >= 0);
      maxPath = Math.max(maxPath, sk.path[i]);
      lowest = Math.min(lowest, at(i)[1]);
    } else assert.equal(sk.path[i], -1);
  }
  assert.ok(maxPath > 150, `longest nerve ${maxPath} cm`);
  assert.ok(lowest < SKELETON.bottom + 0.6, `nerves reach the feet: ${lowest}`);
});

test('the brain sits inside the skull and no skull point cuts into it', () => {
  const brain = brainInSkull(generateBrain(4000, 5).positions);
  // the brain fits inside the cranium's outer ellipsoid
  const inside = (x, y, z) => SKELETON.cranium.some(({ centre: [cx, cy, cz], radii: [rx, ry, rz] }) =>
    ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 < 1);
  for (let i = 0; i < 4000; i++) {
    const x = brain.positions[3 * i], y = brain.positions[3 * i + 1], z = brain.positions[3 * i + 2];
    assert.ok(inside(x, y, z), `brain point ${i} outside: ${x},${y},${z}`);
  }
  // and no skull point lies inside the brain's own volume
  for (let i = 0; i < N; i++) {
    if (sk.part[i] !== PARTS.skull) continue;
    const [x, y, z] = at(i);
    assert.ok((x / 1.12) ** 2 + ((y - 0.08) / 0.92) ** 2 + (z / 1.36) ** 2 > 1, `skull point inside brain ${x},${y},${z}`);
  }
});
