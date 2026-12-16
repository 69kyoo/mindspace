// The bones that move the figure. Every particle rides one or two of them; which ones was worked
// out from the anatomy when the star clouds were baked (tools/bakeFigure.mjs).
export const BONES = {
  pelvis: 0, torso: 1, head: 2, jaw: 3,
  upperArmL: 4, foreArmL: 5, upperArmR: 6, foreArmR: 7,
  thighL: 8, shinL: 9, thighR: 10, shinR: 11,
  still: 12, // the floor, the dust, and the enlarged brain and heart
};
export const BONE_COUNT = 13;
