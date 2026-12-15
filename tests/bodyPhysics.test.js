import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBody, JOINTS } from '../assets/js/lib/bodyPhysics.js';
import { BONES } from '../assets/js/lib/rig.js';

const apply = (m, o, [x, y, z]) => [
  m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12],
  m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13],
  m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14],
];
const at = (m, bone, p) => apply(m, bone * 16, p);
const near = (a, b, eps = 1e-5) => a.every((v, i) => Math.abs(v - b[i]) < eps);
const isIdentity = (m, bone, eps = 1e-6) => [...m.subarray(bone * 16, bone * 16 + 16)]
  .every((v, i) => Math.abs(v - (i % 5 === 0 ? 1 : 0)) < eps);
const run = (body, seconds, input = {}) => { for (let t = 0; t < seconds; t += 1 / 60) body.step(1 / 60, input); };

test('a new body stands still: every bone at rest', () => {
  const m = createBody().matrices;
  assert.equal(m.length, 13 * 16);
  for (let b = 0; b < 13; b++) assert.ok(isIdentity(m, b), `bone ${b}`);
});

test('the same inputs give the same motion', () => {
  const a = createBody(), b = createBody();
  for (const body of [a, b]) { run(body, 2, { look: [0.4, -0.2], near: 0.5 }); body.kick(1); run(body, 1); }
  assert.deepEqual([...a.matrices], [...b.matrices]);
});

test('joints never come apart, however hard the body is shaken', () => {
  const body = createBody();
  run(body, 1, { look: [1, 1] });
  body.kick(2);
  for (let i = 0; i < 40; i++) {
    body.step(1 / 60, { look: [Math.sin(i), Math.cos(i * 0.7)], near: 1 });
    const m = body.matrices;
    for (const s of ['L', 'R']) {
      const upper = BONES[`upperArm${s}`], fore = BONES[`foreArm${s}`];
      assert.ok(near(at(m, BONES.torso, JOINTS[`shoulder${s}`]), at(m, upper, JOINTS[`shoulder${s}`])), 'shoulder');
      assert.ok(near(at(m, upper, JOINTS[`elbow${s}`]), at(m, fore, JOINTS[`elbow${s}`])), 'elbow');
    }
    assert.ok(near(at(m, BONES.torso, JOINTS.neck), at(m, BONES.head, JOINTS.neck)), 'neck');
    assert.ok(near(at(m, BONES.head, JOINTS.jaw), at(m, BONES.jaw, JOINTS.jaw)), 'jaw hinge');
    assert.ok(near(at(m, BONES.pelvis, JOINTS.lumbar), at(m, BONES.torso, JOINTS.lumbar)), 'lumbar');
  }
});

test('the head turns toward the pointer', () => {
  const body = createBody();
  run(body, 3, { look: [1, 0] });
  assert.ok(body.state.headYaw > 0.25, `yaw=${body.state.headYaw}`);
  run(body, 3, { look: [-1, 0] });
  assert.ok(body.state.headYaw < -0.25);
  run(body, 3, { look: [0, 1] });
  assert.ok(body.state.headPitch < -0.1, 'looks up');
});

test('the jaw opens when the pointer is near the head', () => {
  const body = createBody();
  run(body, 2, { near: 0 });
  const shut = body.state.jaw;
  run(body, 2, { near: 1 });
  assert.ok(body.state.jaw > shut + 0.08);
});

test('a jolt makes the arms swing, and it dies down again', () => {
  const body = createBody({ idle: false });
  body.kick(1);
  run(body, 0.3);
  assert.ok(Math.abs(body.state.armL.ax) + Math.abs(body.state.armL.az) > 0.05, 'arms swing');
  run(body, 30); // loose arms: a slow, lively settle
  for (let b = 0; b < 13; b++) assert.ok(isIdentity(body.matrices, b, 2e-3), `bone ${b} back at rest`);
});

test('the floor and the dust never move', () => {
  const body = createBody();
  body.kick(3);
  run(body, 2, { look: [1, -1], near: 1 });
  assert.ok(isIdentity(body.matrices, BONES.still));
});

test('stays bounded under wild input and huge frame gaps', () => {
  const body = createBody();
  let seed = 9;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 3000; i++) {
    if (i % 50 === 0) body.kick(rnd() * 3);
    body.step(rnd() * 2, { look: [rnd() * 4 - 2, rnd() * 4 - 2], near: rnd() });
  }
  const s = body.state;
  for (const v of [s.headYaw, s.headPitch, s.twist, s.jaw, s.armL.ax, s.armL.az, s.armR.flex]) {
    assert.ok(Number.isFinite(v) && Math.abs(v) < 1.3, String(v));
  }
  assert.ok([...body.matrices].every(Number.isFinite));
});
