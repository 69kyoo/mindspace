// What keeps the body alive: it breathes, sways on its feet, turns its head after the
// pointer (overshooting a little, like a real neck), and its arms hang like pendulums, so every
// movement of the body swings them. A jolt (a click) sends a shudder through all of it.
// Damped springs, integrated in fixed small steps; output is one 4×4 matrix per bone (column-
// major, ready for WebGL), in the figure's space. Pure and deterministic.
import { BONES, BONE_COUNT } from './rig.js';

// where the body bends, in figure units (1 = 10 cm); measured on the atlas, see figure.json
export const JOINTS = {
  sole: [0, -8.5337, 0.4142], lumbar: [0, 1.5071, -0.1549], neck: [0, 6.8843, 0.0245], jaw: [0, 7.1774, 0.2666],
  shoulderL: [1.6364, 5.3257, 0.098], elbowL: [2.085, 2.5881, -0.0042],
  shoulderR: [-1.6328, 5.3112, 0.1222], elbowR: [-2.0918, 2.5865, -0.0058],
};
const H = 1 / 120; // integration step (s)

// --- 4×4 column-major helpers ---
const ident = () => { const m = new Float64Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; };
function mul(a, b) {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
const rotX = (t) => { const m = ident(), c = Math.cos(t), s = Math.sin(t); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
const rotY = (t) => { const m = ident(), c = Math.cos(t), s = Math.sin(t); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; };
const rotZ = (t) => { const m = ident(), c = Math.cos(t), s = Math.sin(t); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
const scale = (x, y, z) => { const m = ident(); m[0] = x; m[5] = y; m[10] = z; return m; };
const move = ([x, y, z]) => { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; };
// a transform applied about a pivot point: T(p) · M · T(-p)
const about = (p, m) => mul(mul(move(p), m), move([-p[0], -p[1], -p[2]]));

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const spring = () => ({ a: 0, v: 0 });
// one step of a damped spring towards `to`; returns the acceleration (it drives other parts)
function pull(s, to, k, zeta, force = 0) {
  const acc = -k * (s.a - to) - 2 * zeta * Math.sqrt(k) * s.v + force;
  s.v += acc * H;
  s.a += s.v * H;
  return acc;
}

/** @param {{ idle?: boolean }} [opts] idle: false turns breathing and the idle sway off (tests). */
export function createBody({ idle = true } = {}) {
  const sp = {
    swayX: spring(), swayZ: spring(), twist: spring(), pitch: spring(),
    headYaw: spring(), headPitch: spring(), jaw: spring(),
    axL: spring(), azL: spring(), flexL: spring(), axR: spring(), azR: spring(), flexR: spring(),
  };
  let t = 0, breath = 0, kicks = 0;
  const matrices = new Float32Array(BONE_COUNT * 16);
  for (let b = 0; b < BONE_COUNT; b++) matrices.set(ident(), b * 16);

  function sub(look, near) {
    t += H;
    const live = idle ? 1 : 0;
    breath = live * Math.sin((t * 2 * Math.PI) / 4.6);
    // the body sways on its feet: two slow incommensurate rhythms, leaning a little toward the pointer
    const ax = pull(sp.swayX, live * (0.010 * Math.sin(t * 0.37) + 0.006 * Math.sin(t * 0.93 + 1)) + look[0] * 0.012, 6, 0.5);
    const az = pull(sp.swayZ, live * (0.008 * Math.sin(t * 0.29 + 2) + 0.004 * Math.sin(t * 1.1)) - look[1] * 0.006, 6, 0.5);
    // the head leads, overshooting; the trunk follows it part of the way
    pull(sp.headYaw, clamp(look[0], -1, 1) * 0.55, 40, 0.32);
    pull(sp.headPitch, -clamp(look[1], -1, 1) * 0.3 + 0.03 * breath, 40, 0.32);
    const at = pull(sp.twist, sp.headYaw.a * 0.3, 10, 0.45);
    const ap = pull(sp.pitch, -0.012 * breath, 14, 0.6);
    pull(sp.jaw, live * 0.03 + 0.2 * clamp(near, 0, 1) + 0.015 * breath, 30, 0.5);
    // arms: loose pendulums at the shoulders; whatever the trunk does, they lag behind and swing
    for (const [s, axs, azs, flex] of [[1, sp.axL, sp.azL, sp.flexL], [-1, sp.axR, sp.azR, sp.flexR]]) {
      const aa = pull(axs, 0, 9, 0.11, -az * 3.2 - at * 0.9 * s - ap * 2);
      pull(azs, 0.04 * live * (0.5 + 0.5 * breath), 9, 0.11, -ax * 3.2 * s);
      pull(flex, 0.1 * live + Math.max(0, axs.a) * 0.4, 22, 0.28, -aa * 0.25);
    }
    // keep every joint inside what a body can do
    sp.headYaw.a = clamp(sp.headYaw.a, -0.9, 0.9); sp.headPitch.a = clamp(sp.headPitch.a, -0.6, 0.6);
    sp.twist.a = clamp(sp.twist.a, -0.5, 0.5); sp.pitch.a = clamp(sp.pitch.a, -0.3, 0.3);
    sp.jaw.a = clamp(sp.jaw.a, 0, 0.5);
    sp.swayX.a = clamp(sp.swayX.a, -0.12, 0.12); sp.swayZ.a = clamp(sp.swayZ.a, -0.12, 0.12);
    for (const s of [sp.axL, sp.azL, sp.axR, sp.azR]) s.a = clamp(s.a, -1.1, 1.1);
    for (const s of [sp.flexL, sp.flexR]) s.a = clamp(s.a, 0, 1.2);
    for (const s of Object.values(sp)) s.v = clamp(s.v, -30, 30);
  }

  function compose() {
    const root = about(JOINTS.sole, mul(rotZ(sp.swayX.a), rotX(sp.swayZ.a)));
    const chest = 1 + 0.012 * (breath * 0.5 + 0.5) * (idle ? 1 : 0);
    const torso = mul(mul(root, about(JOINTS.lumbar, mul(rotY(sp.twist.a), rotX(sp.pitch.a)))),
      about(JOINTS.lumbar, scale(chest, 1 + (chest - 1) * 0.3, chest))); // breathing: the ribcage swells from the waist up
    const head = mul(torso, about(JOINTS.neck, mul(rotY(sp.headYaw.a), rotX(sp.headPitch.a))));
    const jaw = mul(head, about(JOINTS.jaw, rotX(sp.jaw.a)));
    const set = (b, m) => matrices.set(m, b * 16);
    set(BONES.pelvis, root); set(BONES.torso, torso); set(BONES.head, head); set(BONES.jaw, jaw);
    for (const [s, sign, axs, azs, flex] of [['L', 1, sp.axL, sp.azL, sp.flexL], ['R', -1, sp.axR, sp.azR, sp.flexR]]) {
      const upper = mul(torso, about(JOINTS[`shoulder${s}`], mul(rotZ(sign * azs.a), rotX(axs.a))));
      set(BONES[`upperArm${s}`], upper);
      set(BONES[`foreArm${s}`], mul(upper, about(JOINTS[`elbow${s}`], rotX(-flex.a))));
      set(BONES[`thigh${s}`], root); set(BONES[`shin${s}`], root);
    }
    set(BONES.still, ident());
  }

  const state = {
    get headYaw() { return sp.headYaw.a; }, get headPitch() { return sp.headPitch.a; },
    get twist() { return sp.twist.a; }, get jaw() { return sp.jaw.a; }, get breath() { return breath; },
    armL: { get ax() { return sp.axL.a; }, get az() { return sp.azL.a; }, get flex() { return sp.flexL.a; } },
    armR: { get ax() { return sp.axR.a; }, get az() { return sp.azR.a; }, get flex() { return sp.flexR.a; } },
  };

  return {
    matrices, state,
    /** dt in seconds; look: pointer in [-1, 1]² (right, up); near: 0..1 how close it is to the head */
    step(dt, { look = [0, 0], near = 0 } = {}) {
      let left = Math.min(Math.max(dt, 0), 0.1); // a long pause (hidden tab) is not a catapult
      const l = [clamp(look[0], -1, 1), clamp(look[1], -1, 1)];
      while (left >= H * 0.5) { sub(l, near); left -= H; }
      compose();
    },
    /** a shudder through the body: the head flinches, the arms fly, the jaw drops */
    kick(power = 1) {
      const p = clamp(power, 0, 3);
      const side = (kicks++ % 2) ? 1 : -1;
      sp.headPitch.v -= 2.6 * p; sp.headYaw.v += 1.2 * p * side;
      sp.twist.v += 1.1 * p * side; sp.swayX.v += 0.09 * p * side; sp.swayZ.v -= 0.06 * p;
      sp.axL.v += 2.5 * p; sp.axR.v -= 2.1 * p; sp.azL.v += 1.8 * p; sp.azR.v += 1.5 * p;
      sp.flexL.v += 4 * p; sp.flexR.v += 3.4 * p; sp.jaw.v += 5 * p;
    },
  };
}
