// Which bone carries each point of the skeleton, so the body can move like one: the renderer
// blends two bone transforms per point (b1 → b2 by w). Positions in cm, body frame of skeleton.js
// (+x is the figure's left, +y up, +z the face). Pure.
import { PARTS } from './skeleton.js';

export const BONES = {
  pelvis: 0, torso: 1, head: 2, jaw: 3,
  upperArmL: 4, foreArmL: 5, upperArmR: 6, foreArmR: 7,
  thighL: 8, shinL: 9, thighR: 10, shinR: 11,
  still: 12, // the floor and the dust
};
export const BONE_COUNT = 13;

const smooth = (e0, e1, v) => {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

// elbow at y ≈ -57, knee at y ≈ -117: a few cm either side are shared, so the joint bends softly
const arm = (s, y) => [BONES[`upperArm${s}`], BONES[`foreArm${s}`], smooth(-53, -61, y)];
const leg = (s, y) => [BONES[`thigh${s}`], BONES[`shin${s}`], smooth(-113, -121, y)];
// the neck belongs half to the head; the lumbar spine half to the pelvis
const spine = (y) => (y > -40 ? [BONES.torso, BONES.head, smooth(-22, -6, y)] : [BONES.torso, BONES.pelvis, smooth(-64, -74, y)]);

/** @returns {[number, number, number]} [bone a, bone b, weight of b] */
export function skinWeights(part, x, y, z) {
  const s = x >= 0 ? 'L' : 'R';
  switch (part) {
    case PARTS.skull: case PARTS.teeth: return [BONES.head, BONES.head, 0];
    case PARTS.jaw: return [BONES.jaw, BONES.jaw, 0];
    case PARTS.spine: return spine(y);
    case PARTS.arms: return arm(s, y);
    case PARTS.hands: return [BONES[`foreArm${s}`], BONES[`foreArm${s}`], 0];
    case PARTS.pelvis: return [BONES.pelvis, BONES.pelvis, 0];
    case PARTS.legs: return leg(s, y);
    case PARTS.feet: return [BONES[`shin${s}`], BONES[`shin${s}`], 0];
    case PARTS.nerves: {
      const ax = Math.abs(x);
      if (ax < 4.5) return spine(y); // the cord
      if (ax >= 14.5) return arm(s, y); // out along the arm, the hand
      if (y > -66) return [BONES.torso, BONES.torso, 0]; // the roots of the arm nerves
      if (y > -79) return [BONES.pelvis, BONES[`thigh${s}`], smooth(-74, -82, y)];
      return leg(s, y);
    }
    default: return [BONES.torso, BONES.torso, 0]; // ribs, sternum, cartilage, shoulder girdle
  }
}
