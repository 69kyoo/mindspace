// A life-size standing human skeleton as a point cloud, built around the brain from brainShape.js.
// Every bone is an implicit surface (signed distance, in centimetres) made of smooth-blended
// primitives; points are scattered evenly over those surfaces and carry their surface normal,
// so the renderer can light them. The nervous system (spinal cord and the main nerves out to
// the fingers and toes) comes as thin threads that know how far they are from the brain.
// Pure and deterministic. Body frame: origin = centre of the brain, +y up, +z the face, cm.
import { mulberry32 } from './brainShape.js';

const K = 0.17; // brain units per cm (the brain is ~16.5 cm long)
const VERTEX = 8.4, SOLE = -167.4; // top of the skull, the soles of the feet (cm)
export const SKELETON = {
  cm: K,
  top: VERTEX * K,
  bottom: SOLE * K,
  halfWidth: 5.3,
  // the cranium's outer shell (vault, forehead, the bowl at the back of the skull base), in brain units
  cranium: [{ centre: [0, 0.4 * K, -0.4 * K], radii: [7.3 * K, 8.0 * K, 9.7 * K] },
    { centre: [0, 1.0 * K, 2.8 * K], radii: [6.7 * K, 6.6 * K, 6.8 * K] },
    { centre: [0, -4.0 * K, -5.4 * K], radii: [5.6 * K, 3.4 * K, 4.8 * K] }],
};
export const PARTS = {
  skull: 0, jaw: 1, teeth: 2, spine: 3, ribs: 4, sternum: 5, shoulders: 6, arms: 7,
  hands: 8, pelvis: 9, legs: 10, feet: 11, cartilage: 12, nerves: 13,
};
// how bright each part is, and how densely it is drawn (small detailed bones get more points)
const SHADE = { 0: 1, 1: 1, 2: 1.15, 3: 1, 4: 0.95, 5: 0.95, 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 0.5, 13: 1 };
const DENSITY = { 0: 1.35, 1: 1.4, 2: 1.6, 3: 1.25, 4: 1.0, 5: 1.0, 6: 1.0, 7: 0.95, 8: 1.7, 9: 1.0, 10: 0.9, 11: 1.6, 12: 0.7 };

// --- implicit primitives (cm) -----------------------------------------------------------
// each is { f(x, y, z) → signed distance, lo: [x, y, z], hi: [x, y, z] }
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

function sphere([cx, cy, cz], r) {
  return { f: (x, y, z) => Math.hypot(x - cx, y - cy, z - cz) - r, lo: [cx - r, cy - r, cz - r], hi: [cx + r, cy + r, cz + r] };
}
function ell([cx, cy, cz], [rx, ry, rz]) {
  return {
    f(x, y, z) {
      const X = (x - cx) / rx, Y = (y - cy) / ry, Z = (z - cz) / rz;
      const k0 = Math.sqrt(X * X + Y * Y + Z * Z);
      const k1 = Math.sqrt((X * X) / (rx * rx) + (Y * Y) / (ry * ry) + (Z * Z) / (rz * rz));
      return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
    },
    lo: [cx - rx, cy - ry, cz - rz], hi: [cx + rx, cy + ry, cz + rz],
  };
}
// a capsule whose radius runs from r1 at a to r2 at b (Inigo Quilez's round cone)
function cone(a, b, r1, r2 = r1) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const l2 = bax * bax + bay * bay + baz * baz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  return {
    f(x, y, z) {
      const pax = x - a[0], pay = y - a[1], paz = z - a[2];
      const yy = pax * bax + pay * bay + paz * baz, zz = yy - l2;
      const xvx = pax * l2 - bax * yy, xvy = pay * l2 - bay * yy, xvz = paz * l2 - baz * yy;
      const x2 = xvx * xvx + xvy * xvy + xvz * xvz, y2 = yy * yy * l2, z2 = zz * zz * l2;
      const k = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
      return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
    },
    lo: [Math.min(a[0] - r1, b[0] - r2), Math.min(a[1] - r1, b[1] - r2), Math.min(a[2] - r1, b[2] - r2)],
    hi: [Math.max(a[0] + r1, b[0] + r2), Math.max(a[1] + r1, b[1] + r2), Math.max(a[2] + r1, b[2] + r2)],
  };
}
// a flat triangular plate of half-thickness t
function plate(a, b, c, t) {
  const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const crs = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const ba = sub(b, a), cb = sub(c, b), ac = sub(a, c), nor = crs(ba, ac);
  const e1 = crs(ba, nor), e2 = crs(cb, nor), e3 = crs(ac, nor), nn = dot(nor, nor);
  const seg = (p, e, len2) => {
    const h = Math.min(1, Math.max(0, dot(e, p) / len2));
    const d = [e[0] * h - p[0], e[1] * h - p[1], e[2] * h - p[2]];
    return dot(d, d);
  };
  const lb = dot(ba, ba), lc = dot(cb, cb), la = dot(ac, ac);
  return {
    f(x, y, z) {
      const pa = [x - a[0], y - a[1], z - a[2]], pb = [x - b[0], y - b[1], z - b[2]], pc = [x - c[0], y - c[1], z - c[2]];
      const inside = Math.sign(dot(e1, pa)) + Math.sign(dot(e2, pb)) + Math.sign(dot(e3, pc)) >= 2;
      const d2 = inside ? dot(nor, pa) ** 2 / nn : Math.min(seg(pa, ba, lb), seg(pb, cb, lc), seg(pc, ac, la));
      return Math.sqrt(d2) - t;
    },
    lo: [0, 1, 2].map((i) => Math.min(a[i], b[i], c[i]) - t),
    hi: [0, 1, 2].map((i) => Math.max(a[i], b[i], c[i]) + t),
  };
}
// smooth union; children far from the query point are skipped by their bounding box
function union(list, k = 0) {
  const lo = [0, 1, 2].map((i) => Math.min(...list.map((p) => p.lo[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...list.map((p) => p.hi[i])));
  return {
    f(x, y, z) {
      let d = 1e9;
      for (const p of list) {
        const ex = Math.max(p.lo[0] - x, 0, x - p.hi[0]), ey = Math.max(p.lo[1] - y, 0, y - p.hi[1]);
        const ez = Math.max(p.lo[2] - z, 0, z - p.hi[2]);
        if (Math.sqrt(ex * ex + ey * ey + ez * ez) > d + k) continue;
        const v = p.f(x, y, z);
        d = k > 0 ? smin(d, v, k) : Math.min(d, v);
      }
      return d;
    },
    lo, hi,
  };
}
const carve = (a, b, k) => ({ f: (x, y, z) => smax(a.f(x, y, z), -b.f(x, y, z), k), lo: a.lo, hi: a.hi });
// a chain of round cones through points [x, y, z, r]
function chain(pts, k = 0.25) {
  const list = [];
  for (let i = 0; i + 1 < pts.length; i++) list.push(cone(pts[i], pts[i + 1], pts[i][3], pts[i + 1][3]));
  return list.length === 1 ? list[0] : union(list, k);
}
// Catmull-Rom through control points; returns n+1 samples
function spline(ctrl, n) {
  const out = [];
  const P = (i) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  for (let s = 0; s <= n; s++) {
    const u = (s / n) * (ctrl.length - 1), i = Math.min(Math.floor(u), ctrl.length - 2), t = u - i;
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    out.push(p1.map((_, j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
      + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t)));
  }
  return out;
}
const lerp1 = (knots, y) => { // knots [[y, v]] with y descending
  if (y >= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) {
    if (y >= knots[i][0]) {
      const [y0, v0] = knots[i - 1], [y1, v1] = knots[i], t = (y - y0) / (y1 - y0), s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return knots[knots.length - 1][1];
};

// --- anatomy ------------------------------------------------------------------------------
// the spine's S-curve: depth (z) of the vertebral bodies at height y
const SPINE_Z = [[-6.5, -2.0], [-12, -1.5], [-18, -2.3], [-22, -3.6], [-30, -6.2], [-37, -7.1], [-44, -6.8],
  [-50, -5.7], [-56, -4.4], [-62, -4.1], [-67, -4.9], [-70, -6.0]];
const spineZ = (y) => lerp1(SPINE_Z, y);
const LEVELS = [];
for (let i = 0; i < 7; i++) LEVELS.push({ kind: 'C', i, y: -7.9 - i * 1.95 });
for (let i = 0; i < 12; i++) LEVELS.push({ kind: 'T', i, y: -21.7 - i * 2.55 });
for (let i = 0; i < 5; i++) LEVELS.push({ kind: 'L', i, y: -52.7 - i * 3.3 });
const sternumZ = (y) => 8.0 + (-25 - y) * 0.12;

function vertebra({ kind, i, y }) {
  const z = spineZ(y);
  const P = {
    C: { r: 0.85 + i * 0.05, sx: 1.3, h: 0.9, canal: 0.85, sp: i === 6 ? 3.0 : 1.4 + i * 0.15, drop: 0.5, tp: 2.1, tpb: 0.4, sr: 0.3 },
    T: { r: 1.2 + i * 0.04, sx: 1.1, h: 1.45 + i * 0.05, canal: 0.7, sp: 3.1, drop: 2.0, tp: 2.6 - i * 0.04, tpb: 1.4, sr: 0.32 },
    L: { r: 1.85 + i * 0.07, sx: 1.3, h: 2.1, canal: 0.85, sp: 2.7, drop: 0.5, tp: 3.2 + (i === 2 ? 0.4 : 0), tpb: 0.5, sr: 0.5 },
  }[kind];
  const zc = z - P.r - P.canal, zl = zc - P.canal * 0.8;
  const parts = [
    // the body: a short, slightly waisted drum
    ell([0, y, z], [P.r * P.sx, P.h / 2 + 0.3, P.r]),
    ell([0, y + P.h * 0.35, z], [P.r * P.sx * 0.98, 0.35, P.r * 0.98]),
    ell([0, y - P.h * 0.35, z], [P.r * P.sx * 0.98, 0.35, P.r * 0.98]),
    // spinous process, down and back
    cone([0, y - 0.1, zl], [0, y - P.drop, zl - P.sp], P.sr + 0.08, P.sr * 0.8),
  ];
  for (const s of [-1, 1]) {
    parts.push(cone([s * P.r * 0.55, y, z - P.r * 0.7], [s * P.r * 0.6, y, zc], 0.32)); // pedicle
    parts.push(cone([s * P.r * 0.6, y, zc], [0, y - 0.1, zl], 0.3)); // lamina
    parts.push(cone([s * P.r * 0.65, y + 0.05, zc], [s * P.tp, y + 0.1, zc - P.tpb], 0.3, 0.26)); // transverse
    parts.push(sphere([s * P.r * 0.62, y + P.h * 0.45, zc - 0.2], 0.35)); // facets
  }
  return union(parts, 0.35);
}

function skullBones() {
  const out = [];
  const cran = union([
    ell([0, 0.4, -0.4], [7.3, 8.0, 9.7]), // cranium
    ell([0, 1.0, 2.8], [6.7, 6.6, 6.8]), // the forehead
    ell([0, -2.0, 7.8], [5.7, 1.05, 1.5]), // brow ridge
    ell([0, -2.6, -9.0], [2.4, 1.0, 0.8]), // occipital bump
    ell([0, -4.0, -5.4], [5.6, 3.4, 4.8]), // the bowl under the back of the brain
    ell([-5.7, -5.6, -1.9], [1.0, 1.6, 1.1]), ell([5.7, -5.6, -1.9], [1.0, 1.6, 1.1]), // mastoids
    ell([0, -4.8, 7.4], [4.7, 1.9, 1.7]), // below the eyes
    ell([0, -7.3, 6.6], [4.1, 2.6, 2.9]), // maxilla
    chain([[-3.3, -8.6, 6.4, 0.75], [-1.7, -8.8, 8.2, 0.75], [0, -8.85, 8.7, 0.75], [1.7, -8.8, 8.2, 0.75], [3.3, -8.6, 6.4, 0.75]], 0.3),
    cone([0, -3.3, 8.9], [0, -5.6, 9.9], 0.55, 0.42), // nasal bones
    ...[-1, 1].flatMap((s) => [
      ell([s * 4.8, -5.2, 6.4], [1.6, 1.4, 1.5]), // cheekbone
      chain([[s * 5.6, -5.3, 5.2, 0.55], [s * 6.7, -5.0, 2.0, 0.5], [s * 6.6, -4.8, -0.4, 0.5]], 0.3), // zygomatic arch
    ]),
  ], 1.1);
  let skull = carve(cran, union([
    ell([-3.1, -3.5, 9.3], [1.85, 1.7, 3.6]), ell([3.1, -3.5, 9.3], [1.85, 1.7, 3.6]), // eye sockets
    ell([0, -6.9, 9.6], [1.1, 1.6, 2.6]), // nasal aperture
  ]), 0.5);
  out.push({ part: PARTS.skull, prim: skull });

  // mandible: a U of bone (three blended threads) with the rami rising to the skull
  const bez = (g, c, t, s) => { const u = 1 - t; return [g[0] * u * u * -1 + c[0] * 2 * u * t + g[0] * t * t, g[1] * (u * u + t * t) + c[1] * 2 * u * t, g[2] * (u * u + t * t) + c[2] * 2 * u * t]; };
  const jawEdge = (g, c, r) => { const pts = []; for (let i = 0; i <= 12; i++) { const p = bez(g, c, i / 12); pts.push([...p, r]); } return chain(pts, 0.3); };
  const jaw = [
    jawEdge([4.9, -12.9, 0.4], [0, -15.8, 16.4], 0.6),
    jawEdge([4.75, -11.9, 0.65], [0, -14.0, 16.0], 0.6),
    jawEdge([4.6, -10.9, 0.9], [0, -12.3, 15.6], 0.55),
    ell([0, -14.1, 8.4], [1.7, 1.1, 0.8]), // chin
  ];
  for (const s of [-1, 1]) {
    jaw.push(plate([s * 4.9, -12.6, 0.4], [s * 5.3, -6.8, -0.6], [s * 4.7, -7.4, 2.4], 0.3));
    jaw.push(chain([[s * 4.9, -12.7, 0.3, 0.65], [s * 5.3, -6.7, -0.6, 0.5]], 0.3));
    jaw.push(ell([s * 5.3, -6.25, -0.7], [1.0, 0.5, 0.6])); // condyle
    jaw.push(cone([s * 4.85, -10.8, 1.2], [s * 4.7, -7.3, 2.4], 0.45, 0.28)); // coronoid
  }
  out.push({ part: PARTS.jaw, prim: union(jaw, 0.4) });

  // teeth: two arches of crowns, incisors flat, molars square
  const teeth = [];
  for (const [y, rx, z0, rz] of [[-9.45, 3.2, 4.9, 3.7], [-10.55, 3.0, 4.6, 3.6]]) {
    for (let i = 0; i < 14; i++) {
      const a = (i - 6.5) / 6.5 * 1.28, back = Math.abs(i - 6.5) / 6.5;
      const size = back < 0.35 ? [0.42, 0.55, 0.28] : back < 0.6 ? [0.42, 0.55, 0.4] : [0.5, 0.45, 0.55];
      teeth.push(ell([Math.sin(a) * rx, y, z0 + Math.cos(a) * rz], size));
    }
  }
  out.push({ part: PARTS.teeth, prim: union(teeth, 0) });
  return out;
}

function trunkBones(nerves) {
  const out = [];
  // the vertebral column, sacrum and coccyx
  for (const lv of LEVELS) out.push({ part: PARTS.spine, prim: vertebra(lv) });
  out.push({ part: PARTS.pelvis, prim: carve(union([
    plate([-5.0, -68.6, -6.0], [5.0, -68.6, -6.0], [0, -77.5, -8.8], 1.0),
    plate([-3.0, -74.0, -7.9], [3.0, -74.0, -7.9], [0, -81.8, -8.3], 0.7),
    ell([0, -68.8, -4.7], [2.5, 1.1, 1.9]),
    cone([0, -69.2, -7.6], [0, -79.4, -9.5], 0.35),
  ], 0.6), union([-70.6, -72.9, -75.1, -77.2].flatMap((y) => [sphere([-1.6, y, -7.0 - (y + 70) * 0.2], 0.48), sphere([1.6, y, -7.0 - (y + 70) * 0.2], 0.48)])), 0.3) });
  out.push({ part: PARTS.pelvis, prim: union([sphere([0, -82.6, -8.3], 0.7), sphere([0, -84.0, -7.8], 0.55), sphere([0, -85.1, -7.1], 0.45)], 0.4) });

  // sternum
  out.push({ part: PARTS.sternum, prim: carve(union([
    ell([0, -27.3, 8.1], [2.6, 2.0, 0.7]),
    ell([0, -32.0, 8.75], [1.6, 3.0, 0.6]), ell([0, -36.5, 9.3], [1.7, 3.0, 0.6]), ell([0, -40.5, 9.75], [1.45, 2.6, 0.6]),
    cone([0, -43.0, 9.9], [0, -45.4, 9.5], 0.45, 0.2),
  ], 0.8), sphere([0, -25.1, 8.1], 0.9), 0.4) });

  // ribs: 12 pairs, each a flat band (two blended threads); 1–7 reach the sternum through
  // cartilage, 8–10 join the cartilage above, 11–12 float
  const W = [5.6, 8.2, 10.2, 11.6, 12.6, 13.2, 13.5, 13.4, 13.0, 12.2, 11.0, 9.6];
  const DROP = [3.2, 5.6, 7.5, 8.8, 9.5, 9.8, 10.0, 10.2, 10.2, 10.0];
  const XE = [4.5, 6.2, 7.0, 7.6, 8.4, 9.2, 10.0, 10.8, 11.0, 11.0];
  const YS = [-26.5, -28.8, -31.4, -34.0, -36.6, -39.2, -41.6];
  for (let k = 0; k < 12; k++) {
    const yh = LEVELS[7 + k].y, zb = spineZ(yh);
    for (const s of [-1, 1]) {
      let ctrl;
      if (k < 10) {
        const ya = yh - DROP[k], zf = sternumZ(ya);
        ctrl = [[s * 1.5, yh, zb - 0.8], [s * 3.2, yh + 0.1, zb - 2.4], [s * W[k] * 0.62, yh - 1.0, zb - 3.2],
          [s * W[k], yh - 3.8, (zb - 3 + zf) / 2 - 0.5], [s * (XE[k] + (W[k] - XE[k]) * 0.45), ya + 1.6, zf - 2.2], [s * XE[k], ya, zf - 0.9]];
      } else {
        ctrl = [[s * 1.5, yh, zb - 0.8], [s * 3.2, yh + 0.1, zb - 2.4], [s * W[k] * 0.7, yh - 1.4, zb - 3.0],
          [s * W[k], yh - 4.2, zb + (k === 10 ? 2.5 : 0.8)], [s * W[k] * 0.93, yh - 5.4, zb + (k === 10 ? 5.5 : 3.0)]];
      }
      const path = spline(ctrl, 16);
      const band = (dy, r) => chain(path.map((p, i) => [p[0], p[1] + dy, p[2], r * (i < 3 ? 1.15 : i > 13 ? 0.9 : 1)]), 0.2);
      out.push({ part: PARTS.ribs, prim: union([band(0.32, 0.38), band(-0.32, 0.38)], 0.35) });
      nerves.push({ from: { cordY: yh }, pts: path.map((p) => [p[0] * 0.97, p[1] - 0.75, p[2] * 0.97]) });
      if (k < 10) {
        const end = ctrl[ctrl.length - 1];
        let cart;
        if (k < 7) cart = [[...end, 0.45], [s * (end[0] * s * 0.55 + 1.0), (end[1] + YS[k]) / 2 - (k > 3 ? 0.8 : 0), sternumZ(YS[k]) - 0.3, 0.42], [s * 1.5, YS[k], sternumZ(YS[k]), 0.4]];
        else {
          const tx = 3.0 + (k - 7) * 2.2, ty = -43.5 - (k - 7) * 1.8;
          cart = [[...end, 0.42], [s * (end[0] * s * 0.6 + tx * 0.4), (end[1] + ty) / 2 + 1.2, sternumZ(ty) - 1.4, 0.4], [s * tx, ty, sternumZ(ty) - 0.8 - (k - 7) * 0.9, 0.38]];
        }
        out.push({ part: PARTS.cartilage, prim: chain(spline(cart.map((p) => p.slice(0, 3)), 8).map((p, i, a) => [...p, cart[0][3] - (i / (a.length - 1)) * 0.06]), 0.2) });
      }
    }
  }
  return out;
}

function limbBones(nerves) {
  const out = [];
  for (const s of [-1, 1]) {
    const X = (x) => s * x;
    // --- shoulder girdle
    out.push({ part: PARTS.shoulders, prim: chain([[X(2.0), -25.6, 8.0, 0.78], [X(6), -24.8, 8.3, 0.6], [X(10.5), -24.0, 6.2, 0.55], [X(14), -23.6, 2.8, 0.6], [X(16.2), -23.6, 0.3, 0.72]], 0.3) });
    out.push({ part: PARTS.shoulders, prim: union([
      plate([X(8.5), -25.6, -10.1], [X(9.6), -41.6, -9.6], [X(14.3), -28.0, -5.1], 0.28),
      cone([X(8.5), -25.6, -10.1], [X(9.6), -41.6, -9.6], 0.38, 0.45), // medial border
      cone([X(14.3), -28.0, -5.1], [X(9.6), -41.6, -9.6], 0.6, 0.45), // lateral border
      cone([X(8.5), -25.6, -10.1], [X(12.6), -25.8, -7.0], 0.35), // superior border
      chain([[X(8.9), -29.0, -10.7, 0.35], [X(13.0), -26.6, -9.2, 0.55], [X(16.0), -23.9, -4.2, 0.62]], 0.4), // spine of scapula
      ell([X(16.5), -23.9, -1.8], [1.3, 0.55, 1.8]), // acromion
      chain([[X(13.6), -25.7, -4.4, 0.55], [X(13.4), -26.0, -1.2, 0.5], [X(12.6), -27.2, 0.6, 0.42]], 0.3), // coracoid
      ell([X(15.0), -27.8, -3.4], [0.6, 1.8, 1.3]), // glenoid
    ], 0.5) });

    // --- arm (slightly away from the body, palm forward)
    out.push({ part: PARTS.arms, prim: union([
      sphere([X(17.4), -27.8, -2.4], 2.25),
      ell([X(19.0), -27.4, -1.4], [1.2, 1.6, 1.4]),
      chain([[X(18.2), -30.5, -2.2, 1.55], [X(19.2), -40, -2.3, 1.2], [X(20.2), -50, -2.4, 1.15], [X(20.8), -54.5, -2.3, 1.45]], 0.6),
      ell([X(21.0), -56.8, -2.1], [3.0, 1.3, 1.6]),
      sphere([X(23.6), -56.4, -2.3], 0.75), sphere([X(18.3), -56.4, -2.6], 0.9),
      sphere([X(22.3), -57.6, -1.2], 0.95), ell([X(20.2), -57.7, -1.6], [1.3, 1.0, 1.1]),
    ], 0.7) });
    out.push({ part: PARTS.arms, prim: union([ // radius
      ell([X(22.4), -59.2, -1.3], [1.1, 0.55, 1.1]),
      cone([X(22.4), -59.6, -1.2], [X(22.6), -62.5, -0.9], 0.6, 0.55), sphere([X(22.3), -62.8, -0.7], 0.65),
      chain([[X(22.6), -62.5, -0.9, 0.6], [X(23.6), -72, 0.3, 0.62], [X(24.6), -80.5, 1.2, 0.85]], 0.4),
      ell([X(24.9), -82.6, 1.4], [1.7, 1.1, 1.3]), sphere([X(26.3), -83.6, 1.3], 0.45),
    ], 0.5) });
    out.push({ part: PARTS.arms, prim: union([ // ulna
      ell([X(20.0), -56.6, -3.6], [1.1, 1.5, 1.0]), ell([X(20.3), -58.8, -2.4], [1.0, 1.6, 1.1]), sphere([X(20.4), -59.4, -1.2], 0.6),
      chain([[X(20.4), -59.5, -2.6, 0.85], [X(21.2), -70, -1.2, 0.6], [X(22.2), -80.5, 0.3, 0.5]], 0.4),
      sphere([X(22.4), -82.3, 0.6], 0.8), sphere([X(22.0), -83.3, 0.2], 0.35),
    ], 0.5) });

    // --- hand: carpals, metacarpals, phalanges; fingers gently curled forward
    const hand = [];
    [25.6, 24.5, 23.4, 22.6].forEach((x) => hand.push(ell([X(x), -84.7, 1.6], [0.72, 0.6, 0.75])));
    [25.9, 24.8, 23.7, 22.8].forEach((x) => hand.push(ell([X(x), -86.1, 1.9], [0.68, 0.65, 0.8])));
    hand.push(ell([X(26.5), -86.0, 2.5], [0.7, 0.7, 0.7]));
    out.push({ part: PARTS.hands, prim: union(hand, 0.2) });
    const tips = [];
    const FINGERS = [[25.9, 26.6, 0.06, [3.9, 2.3, 1.7]], [24.6, 24.8, 0, [4.4, 2.7, 1.9]], [23.4, 23.0, -0.05, [4.1, 2.6, 1.8]], [22.4, 21.3, -0.1, [3.2, 1.8, 1.6]]];
    for (const [xb, xh, fan, L] of FINGERS) {
      const bones = [];
      const head = [X(xh), -92.6, 2.4];
      bones.push(cone([X(xb), -86.9, 2.0], head, 0.5, 0.42), sphere(head, 0.55));
      let p = head, d = [s * fan, -1, 0.12];
      const R = [[0.48, 0.38], [0.4, 0.33], [0.34, 0.24]];
      for (let j = 0; j < 3; j++) {
        d = [d[0], d[1], d[2] + 0.28];
        const l = Math.hypot(...d), q = [p[0] + (d[0] / l) * L[j], p[1] + (d[1] / l) * L[j], p[2] + (d[2] / l) * L[j]];
        bones.push(cone(p, q, R[j][0], R[j][1]));
        if (j < 2) bones.push(sphere(q, R[j][1] + 0.08));
        p = q;
      }
      tips.push(p);
      out.push({ part: PARTS.hands, prim: union(bones, 0.15) });
    }
    const thumb = [[X(26.6), -86.6, 2.6, 0.55], [X(28.0), -90.2, 4.4, 0.5], [X(28.8), -93.0, 5.6, 0.42], [X(29.3), -95.2, 6.2, 0.28]];
    out.push({ part: PARTS.hands, prim: union([chain(thumb, 0.15), sphere(thumb[1], 0.55), sphere(thumb[2], 0.45)], 0.12) });
    tips.push(thumb[3].slice(0, 3));

    // --- hip bone: the iliac wing is a shell of a flaring cone, clipped to its outline
    const crest = (z) => -63.2 - 0.075 * (z + 1.5) ** 2;
    const ilium = {
      f(x, y, z) {
        const t = y + 76, a = 6.8 + 0.5 * t, b = 6.0 + 0.22 * t;
        const f0 = (Math.hypot(x / a, (z + 0.8) / b) - 1) * Math.min(a, b);
        let d = Math.abs(f0) - 0.45;
        d = smax(d, y - crest(z), 0.8);
        d = smax(d, -75.5 - y, 0.8);
        d = smax(d, z - 6.2, 0.8);
        d = smax(d, -9.4 - z, 0.8);
        return smax(d, 4.7 - s * x, 0.8);
      },
      lo: [s > 0 ? 4 : -14.5, -77, -10.2], hi: [s > 0 ? 14.5 : -4, -62.4, 7.2],
    };
    out.push({ part: PARTS.pelvis, prim: carve(union([
      ilium,
      ell([X(8.3), -76.5, 0.8], [2.5, 3.0, 3.2]), // body around the hip socket
      cone([X(8.0), -78.0, 3.4], [X(1.6), -80.2, 6.6], 1.0, 0.9), // superior pubic ramus
      ell([X(1.1), -81.6, 6.3], [0.9, 2.0, 1.1]), // symphysis
      chain([[X(1.6), -83.3, 5.6, 0.8], [X(4.6), -85.0, 2.4, 0.8]], 0.3), // inferior ramus
      ell([X(6.6), -85.2, -1.0], [1.3, 1.9, 1.5]), // ischial tuberosity
      chain([[X(8.6), -78.8, -0.8, 1.5], [X(7.2), -83.2, -1.4, 1.3]], 0.4), // ischium
      cone([X(6.6), -80.6, -3.0], [X(5.0), -81.2, -4.6], 0.5, 0.3),
    ], 0.7), sphere([X(10.0), -77.2, 1.7], 2.45), 0.4) });

    // --- leg
    out.push({ part: PARTS.legs, prim: union([
      sphere([X(9.5), -77.2, 1.6], 2.2),
      cone([X(9.5), -77.2, 1.6], [X(12.2), -79.6, 0.6], 1.5, 1.65),
      ell([X(13.4), -79.2, -0.3], [1.3, 2.0, 1.7]), sphere([X(11.0), -83.4, -0.6], 0.75),
      chain([[X(12.4), -81.5, 0.4, 1.55], [X(11.4), -97, 1.5, 1.25], [X(10.5), -110, 0.9, 1.4], [X(10.2), -114.5, 0.4, 1.9]], 0.8),
      ell([X(8.3), -117.5, -0.2], [1.7, 1.8, 2.5]), ell([X(12.1), -117.5, -0.2], [1.7, 1.8, 2.4]),
    ], 0.7) });
    out.push({ part: PARTS.legs, prim: ell([X(10.3), -115.8, 3.0], [2.0, 2.4, 0.85]) }); // kneecap
    out.push({ part: PARTS.legs, prim: union([ // tibia
      ell([X(10.2), -120.2, 0.0], [3.7, 1.1, 2.6]), ell([X(10.2), -121.6, 0.1], [3.2, 1.8, 2.2]), sphere([X(10.2), -123.2, 2.2], 0.9),
      chain([[X(10.1), -123, 0.3, 1.55], [X(10.0), -140, 0.4, 1.15], [X(9.9), -154, 0.0, 1.25]], 0.6),
      ell([X(9.9), -157.3, -0.1], [2.0, 1.5, 1.8]), ell([X(8.2), -158.6, 0.0], [0.8, 1.4, 0.9]),
    ], 0.6) });
    out.push({ part: PARTS.legs, prim: union([ // fibula
      sphere([X(13.4), -122.4, -1.2], 0.95),
      chain([[X(13.3), -123.5, -1.2, 0.55], [X(12.9), -142, -0.9, 0.5], [X(12.4), -156, -0.8, 0.6]], 0.4),
      ell([X(12.2), -159.0, -0.9], [0.7, 1.6, 1.0]),
    ], 0.4) });

    // --- foot, turned slightly outward
    const F = (dx, y, z) => [s * (10.0 + dx + 0.14 * z), y, z];
    out.push({ part: PARTS.feet, prim: union([
      ell(F(0.1, -160.3, 0.6), [1.7, 1.2, 2.3]),
      chain([[...F(0.4, -161.3, -0.6), 1.6], [...F(0.5, -163.6, -3.6), 1.8]], 0.5), ell(F(0.5, -164.9, -4.6), [1.4, 1.6, 1.6]),
      ell(F(-0.7, -161.6, 3.0), [1.3, 1.1, 0.8]), ell(F(1.6, -163.0, 2.6), [1.0, 1.0, 1.3]),
      ell(F(-1.6, -162.4, 4.6), [0.6, 1.0, 0.9]), ell(F(-0.5, -162.4, 4.6), [0.6, 1.0, 0.9]), ell(F(0.5, -162.6, 4.6), [0.6, 1.0, 0.9]),
    ], 0.35) });
    const toes = [];
    const DXB = [-1.6, -0.5, 0.4, 1.2, 2.0], DXH = [-2.3, -0.7, 0.6, 1.8, 3.0], ZH = [12.6, 12.3, 11.7, 11.0, 10.0];
    const YB = [-162.8, -162.9, -163.2, -163.6, -164.0];
    for (let i = 0; i < 5; i++) {
      const big = i === 0, head = F(DXH[i], -166.0, ZH[i]);
      const bones = [cone(F(DXB[i], YB[i], 5.6), head, big ? 0.8 : 0.55, big ? 0.6 : 0.38), sphere(head, big ? 0.85 : 0.6)];
      const L = big ? [3.0, 2.4] : [2.2, 1.2, 1.0].map((l) => l * (1 - i * 0.05));
      let p = head;
      L.forEach((l, j) => {
        const q = F(DXH[i] + (DXH[i] - DXB[i]) * 0.05 * (j + 1), -166.4 - j * 0.12, ZH[i] + L.slice(0, j + 1).reduce((a, b) => a + b, 0));
        const r = big ? [0.62, 0.5] : [0.42, 0.34, 0.28];
        bones.push(cone(p, q, r[j], (r[j + 1] ?? r[j] * 0.75)));
        p = q;
      });
      toes.push(p);
      out.push({ part: PARTS.feet, prim: union(bones, 0.15) });
    }

    // --- the main nerves of this side (they start on the spinal cord)
    const wrist = [X(24.0), -84.8, 2.9];
    nerves.push({ from: { cordY: -16.5 }, pts: spline([[X(1.2), -16.5, -2.8], [X(6), -21, -1.5], [X(12), -26.5, -1.0], [X(16.5), -33, -1.6], [X(19.3), -45, -1.8], [X(20.6), -56, -0.2], [X(22.2), -70, 0.9], wrist], 40) });
    const arm = nerves.length - 1;
    for (const tip of tips) nerves.push({ from: { nerve: arm }, pts: spline([wrist, [(wrist[0] + tip[0]) / 2, -89.5, 2.9], tip], 10) });
    const ankle = [X(9.3), -159.2, -1.6];
    nerves.push({ from: { cordY: -71 }, pts: spline([[X(1.5), -71, -6.6], [X(5.5), -76, -6.0], [X(9.5), -83, -4.2], [X(10.8), -100, -2.8], [X(10.0), -117, -2.8], [X(9.6), -140, -1.8], ankle], 44) });
    const leg = nerves.length - 1;
    for (const tip of toes) nerves.push({ from: { nerve: leg }, pts: spline([ankle, F(-0.6, -165.4, 2.0), [tip[0], tip[1] + 0.3, tip[2] - 2.5], tip], 10) });
    nerves.push({ from: { cordY: -60 }, pts: spline([[X(1.4), -60, -3.2], [X(5), -68, 0.5], [X(8.0), -77, 5.2], [X(10.0), -95, 3.4], [X(9.4), -112, 2.4]], 20) });
  }
  return out;
}

// --- sampling ------------------------------------------------------------------------------
const BAND = 0.22;
function grad(f, x, y, z) {
  const h = 0.01, k = 1 / (2 * h);
  return [(f(x + h, y, z) - f(x - h, y, z)) * k, (f(x, y + h, z) - f(x, y - h, z)) * k, (f(x, y, z + h) - f(x, y, z - h)) * k];
}
function estimateArea(prim, rand) {
  const { lo, hi } = prim, M = 1500;
  let n = 0;
  for (let i = 0; i < M; i++) {
    const d = prim.f(lo[0] - BAND + rand() * (hi[0] - lo[0] + 2 * BAND), lo[1] - BAND + rand() * (hi[1] - lo[1] + 2 * BAND),
      lo[2] - BAND + rand() * (hi[2] - lo[2] + 2 * BAND));
    if (Math.abs(d) < BAND) n++;
  }
  const vol = (hi[0] - lo[0] + 2 * BAND) * (hi[1] - lo[1] + 2 * BAND) * (hi[2] - lo[2] + 2 * BAND);
  return Math.max(0.3, ((n + 0.5) / M) * vol / (2 * BAND));
}
function sampleSurface(prim, rand, emit) {
  const { f, lo, hi } = prim;
  for (let tries = 0; tries < 200000; tries++) {
    let x = lo[0] - BAND + rand() * (hi[0] - lo[0] + 2 * BAND), y = lo[1] - BAND + rand() * (hi[1] - lo[1] + 2 * BAND);
    let z = lo[2] - BAND + rand() * (hi[2] - lo[2] + 2 * BAND);
    let d = f(x, y, z);
    if (Math.abs(d) > BAND) continue;
    let g;
    for (let k = 0; k < 2; k++) {
      g = grad(f, x, y, z);
      const g2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2];
      if (g2 < 1e-12) break;
      const s = d / g2;
      x -= g[0] * s; y -= g[1] * s; z -= g[2] * s;
      d = f(x, y, z);
    }
    g = grad(f, x, y, z);
    const gl = Math.hypot(g[0], g[1], g[2]);
    if (gl < 1e-9 || Math.abs(d) > 0.05) continue;
    emit(x, y, z, g[0] / gl, g[1] / gl, g[2] / gl);
    return;
  }
}

/** The brain from generateBrain, narrowed and lengthened to sit in the skull; normals point outward. */
export function brainInSkull(brainPositions) {
  const n = brainPositions.length / 3;
  const positions = new Float32Array(3 * n), normals = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const x = brainPositions[3 * i] * 0.72, y = brainPositions[3 * i + 1], z = brainPositions[3 * i + 2] * 1.18;
    positions[3 * i] = x; positions[3 * i + 1] = y; positions[3 * i + 2] = z;
    const nx = x - Math.sign(x) * 0.58, ny = y - 0.08, nz = z, l = Math.hypot(nx, ny, nz) || 1;
    normals[3 * i] = nx / l; normals[3 * i + 1] = ny / l; normals[3 * i + 2] = nz / l;
  }
  return { positions, normals };
}

export function generateSkeleton(count, seed = 1) {
  const rand = mulberry32(seed);
  const positions = new Float32Array(3 * count), normals = new Float32Array(3 * count), scatter = new Float32Array(3 * count);
  const part = new Uint8Array(count), shade = new Float32Array(count), path = new Float32Array(count).fill(-1);

  const nerves = [];
  const bones = [...skullBones(), ...trunkBones(nerves), ...limbBones(nerves)];
  // the spinal cord runs in the canal from the brain stem to the lumbar spine, then the cauda
  const cordPts = [[0, -4.6, -1.7], [0, -6.6, -2.2]];
  for (let y = -8; y >= -53; y -= 1.5) cordPts.push([0, y, spineZ(y) - (y > -21 ? 1.75 : y > -52 ? 2.05 : 2.6)]);
  cordPts.push([0, -60, spineZ(-60) - 2.7], [0, -68, spineZ(-68) - 2.3], [0, -74, -8.0]);
  nerves.unshift({ from: null, pts: cordPts });

  // nerve start offsets: distance along the cord or along the parent nerve
  const lens = nerves.map((nv) => { const L = [0]; for (let i = 1; i < nv.pts.length; i++) L.push(L[i - 1] + Math.hypot(nv.pts[i][0] - nv.pts[i - 1][0], nv.pts[i][1] - nv.pts[i - 1][1], nv.pts[i][2] - nv.pts[i - 1][2])); return L; });
  const start = new Array(nerves.length).fill(0);
  const cordAt = (y) => { let best = 0; nerves[0].pts.forEach((p, i) => { if (Math.abs(p[1] - y) < Math.abs(nerves[0].pts[best][1] - y)) best = i; }); return lens[0][best]; };
  nerves.forEach((nv, i) => {
    if (!nv.from) return;
    if ('cordY' in nv.from) start[i] = cordAt(nv.from.cordY);
    else { const p = nv.from.nerve + 1; start[i] = start[p] + lens[p][lens[p].length - 1]; } // +1: the cord was put first
  });

  const nNerve = Math.round(count * 0.14), nBone = count - nNerve;
  const weights = bones.map((b) => estimateArea(b.prim, rand) * DENSITY[b.part]);
  const total = weights.reduce((a, b) => a + b, 0);
  const shares = weights.map((w) => Math.floor((w / total) * nBone));
  let rest = nBone - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0; i = (i + 1) % shares.length, rest--) shares[i]++;

  let i = 0;
  const put = (x, y, z, nx, ny, nz, id, p = -1) => {
    positions[3 * i] = x * K; positions[3 * i + 1] = y * K; positions[3 * i + 2] = z * K;
    normals[3 * i] = nx; normals[3 * i + 1] = ny; normals[3 * i + 2] = nz;
    part[i] = id; path[i] = p;
    shade[i] = SHADE[id] * (0.85 + rand() * 0.15);
    const u = rand() * 2 - 1, phi = rand() * Math.PI * 2, r = 16 + rand() * 12, sq = Math.sqrt(1 - u * u);
    scatter[3 * i] = sq * Math.cos(phi) * r;
    scatter[3 * i + 1] = (SKELETON.top + SKELETON.bottom) / 2 + u * r * 1.3;
    scatter[3 * i + 2] = sq * Math.sin(phi) * r;
    i++;
  };
  bones.forEach((b, k) => {
    for (let n = 0; n < shares[k]; n++) {
      const before = i;
      sampleSurface(b.prim, rand, (x, y, z, nx, ny, nz) => put(x, y, z, nx, ny, nz, b.part));
      if (i === before) put(...b.prim.lo, 0, 1, 0, b.part); // never happens for a sane primitive
    }
  });

  const nerveTotal = lens.reduce((a, L) => a + L[L.length - 1], 0);
  nerves.forEach((nv, k) => {
    const L = lens[k], len = L[L.length - 1];
    const n = k === nerves.length - 1 ? count - i : Math.round((len / nerveTotal) * nNerve);
    for (let m = 0; m < n && i < count; m++) {
      const at = rand() * len;
      let j = 1;
      while (j < L.length - 1 && L[j] < at) j++;
      const t = (at - L[j - 1]) / Math.max(1e-6, L[j] - L[j - 1]), a = nv.pts[j - 1], b = nv.pts[j];
      const u = rand() * 2 - 1, phi = rand() * Math.PI * 2, sq = Math.sqrt(1 - u * u), r = (k === 0 ? 0.35 : 0.14) * Math.sqrt(rand());
      const nx = sq * Math.cos(phi), ny = u, nz = sq * Math.sin(phi);
      put(a[0] + (b[0] - a[0]) * t + nx * r, a[1] + (b[1] - a[1]) * t + ny * r, a[2] + (b[2] - a[2]) * t + nz * r, nx, ny, nz, PARTS.nerves, start[k] + at);
    }
  });
  while (i < count) put(0, -30, -6, 0, 1, 0, PARTS.nerves, 30);
  return { positions, normals, scatter, part, shade, path };
}

