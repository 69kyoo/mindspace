import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BONES, skinWeights } from '../assets/js/lib/rig.js';
import { PARTS } from '../assets/js/lib/skeleton.js';

const main = ([a, b, w]) => (w < 0.5 ? a : b);

test('skull and teeth move with the head, the jaw on its own', () => {
  assert.equal(main(skinWeights(PARTS.skull, 0, 2, 3)), BONES.head);
  assert.equal(main(skinWeights(PARTS.teeth, 1, -11, 7)), BONES.head);
  assert.equal(main(skinWeights(PARTS.jaw, 3, -13, 8)), BONES.jaw);
});

test('arms: upper arm above the elbow, forearm and hand below, per side', () => {
  assert.equal(main(skinWeights(PARTS.arms, 20, -42, -2)), BONES.upperArmL);
  assert.equal(main(skinWeights(PARTS.arms, 23, -72, 0)), BONES.foreArmL);
  assert.equal(main(skinWeights(PARTS.hands, 25, -92, 2)), BONES.foreArmL);
  assert.equal(main(skinWeights(PARTS.arms, -20, -42, -2)), BONES.upperArmR);
  assert.equal(main(skinWeights(PARTS.hands, -25, -92, 2)), BONES.foreArmR);
});

test('the elbow bends smoothly: points at the joint are shared by both bones', () => {
  const [a, b, w] = skinWeights(PARTS.arms, 21, -57, -2);
  assert.deepEqual([a, b], [BONES.upperArmL, BONES.foreArmL]);
  assert.ok(w > 0.3 && w < 0.7, `w=${w}`);
});

test('legs: thigh above the knee, shin and foot below', () => {
  assert.equal(main(skinWeights(PARTS.legs, 10, -95, 1)), BONES.thighL);
  assert.equal(main(skinWeights(PARTS.legs, -10, -140, 0)), BONES.shinR);
  assert.equal(main(skinWeights(PARTS.feet, 9, -164, 6)), BONES.shinL);
});

test('the spine blends into the head at the neck and into the pelvis low down', () => {
  const neck = skinWeights(PARTS.spine, 0, -14, -4);
  assert.deepEqual(neck.slice(0, 2), [BONES.torso, BONES.head]);
  assert.ok(neck[2] > 0.1 && neck[2] < 0.9);
  assert.equal(main(skinWeights(PARTS.spine, 0, -40, -6)), BONES.torso);
  assert.equal(main(skinWeights(PARTS.spine, 0, -76, -6)), BONES.pelvis);
  assert.equal(main(skinWeights(PARTS.ribs, 12, -40, 2)), BONES.torso);
  assert.equal(main(skinWeights(PARTS.pelvis, 12, -72, 2)), BONES.pelvis);
});

test('nerves follow the limb they run in', () => {
  assert.equal(main(skinWeights(PARTS.nerves, 0, -40, -7)), BONES.torso);
  assert.equal(main(skinWeights(PARTS.nerves, 0, -3, -1.5)), BONES.head);
  assert.equal(main(skinWeights(PARTS.nerves, 19.3, -45, -1.8)), BONES.upperArmL);
  assert.equal(main(skinWeights(PARTS.nerves, -24, -88, 2.9)), BONES.foreArmR);
  assert.equal(main(skinWeights(PARTS.nerves, 10, -140, -2)), BONES.shinL);
  assert.equal(main(skinWeights(PARTS.nerves, 9.5, -83, -4)), BONES.thighL);
});

test('every weight is between 0 and 1 and every bone exists', () => {
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 4000; i++) {
    const part = Math.floor(rnd() * 14);
    const [a, b, w] = skinWeights(part, (rnd() - 0.5) * 60, 10 - rnd() * 180, (rnd() - 0.5) * 30);
    assert.ok(w >= 0 && w <= 1 && Number.isFinite(w));
    assert.ok(a >= 0 && a < 12 && b >= 0 && b < 12);
  }
});
