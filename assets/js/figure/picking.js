// Which star is under the pointer. Runs on the CPU over the same posed positions the shader uses;
// tens of thousands of points take a couple of milliseconds. Pure.
import { KIND } from '../lib/formationCodec.js';

/** Where a star is in the posed body (without the simulation's small offset). */
export function posed(cloud, bones, i, out = [0, 0, 0]) {
  const x = cloud.position[3 * i], y = cloud.position[3 * i + 1], z = cloud.position[3 * i + 2];
  const a = cloud.boneA[i] * 16, b = cloud.boneB[i] * 16, w = cloud.weight[i];
  for (let r = 0; r < 3; r++) {
    const pa = bones[a + r] * x + bones[a + 4 + r] * y + bones[a + 8 + r] * z + bones[a + 12 + r];
    out[r] = w > 0 ? pa * (1 - w) + w * (bones[b + r] * x + bones[b + 4 + r] * y + bones[b + 8 + r] * z + bones[b + 12 + r]) : pa;
  }
  return out;
}

/** World point → px in a w×h window; [x, y, depth], depth <= 0 is behind the camera. */
export function project(viewProj, p, w, h) {
  const m = viewProj, d = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
  return [
    ((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / d * 0.5 + 0.5) * w,
    (0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / d * 0.5) * h,
    d,
  ];
}

/**
 * The star nearest to the pointer, preferring those in front.
 * @param {{ count: number, radius: number, accept?: (i: number) => boolean }} opts radius in px
 * @returns {number} its index, or -1
 */
export function pick(cloud, bones, viewProj, w, h, x, y, { count, radius, accept }) {
  let best = -1, bestScore = Infinity;
  const p = [0, 0, 0], n = Math.min(count, cloud.count);
  for (let i = 0; i < n; i++) {
    const k = cloud.kind[i];
    if (k === KIND.dust || k === KIND.floor || k === KIND.ghost) continue;
    posed(cloud, bones, i, p);
    const [sx, sy, d] = project(viewProj, p, w, h);
    if (d < 0.2) continue;
    const off = Math.hypot(sx - x, sy - y);
    if (off > radius) continue;
    const score = d + (off / radius) * 0.6; // one radius off counts as much as lying 6 cm farther back
    if (score < bestScore && (!accept || accept(i))) { best = i; bestScore = score; }
  }
  return best;
}

/** Middle, size and facing of a region in a structure, for the camera and the labels. */
export function measure(cloud, inRegion) {
  const c = [0, 0, 0], n = [0, 0, 0];
  let k = 0, far = 0;
  for (let i = 0; i < cloud.count; i += 3) {
    if (!inRegion(cloud.part[i])) continue;
    k++;
    for (let a = 0; a < 3; a++) { c[a] += cloud.position[3 * i + a]; n[a] += cloud.normal[3 * i + a]; }
  }
  if (!k) return null;
  for (let a = 0; a < 3; a++) c[a] /= k;
  for (let i = 0; i < cloud.count; i += 3) {
    if (inRegion(cloud.part[i])) far = Math.max(far, Math.hypot(...c.map((v, a) => v - cloud.position[3 * i + a])));
  }
  const l = Math.hypot(...n) || 1;
  return { centre: c, radius: far, facing: n.map((v) => v / l), points: k * 3 };
}
