// Turns the BodyParts3D atlas (CC BY 4.0) into the star clouds in assets/figure.
//   node tools/bakeFigure.mjs <folder with the .obj files of isa_BP3D_4.0_obj_99.zip>
// Four structures share the same N particles, so any one can flow into any other:
//   skeleton (with its brain, heart and main nerves inside), brain, heart, nerves.
// The order of the particles matters: every prefix is an evenly spread, complete figure, so a
// weaker device just draws (and downloads) fewer of them. Deterministic.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { BONES_LIST, BRAIN_LIST, HEART_LIST, REGIONS } from './atlasParts.mjs';
import { buildNerves } from './nerves.mjs';
import { encodeFormation, KIND } from '../assets/js/lib/formationCodec.js';
import { BONES } from '../assets/js/lib/rig.js';

const DIR = process.argv[2];
if (!DIR) throw new Error('usage: node tools/bakeFigure.mjs <obj folder>');
const OUT = new URL('../assets/figure/', import.meta.url);
const N = 96000, BASE = 36000, BLOCK = 3000, UNIT = 0.1; // world unit = 10 cm
const R = Object.fromEntries(REGIONS.map((r) => [r.key, r.id]));

let seed = 20261216;
const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const log = (...a) => console.log(`[${(performance.now() / 1000).toFixed(1)}s]`, ...a);

// --- meshes --------------------------------------------------------------------------------
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.obj')).map((f) => {
  const fd = fs.openSync(path.join(DIR, f), 'r'), b = Buffer.alloc(1500); fs.readSync(fd, b, 0, 1500, 0); fs.closeSync(fd);
  const name = /English name : (.*)/.exec(b.toString('utf8'))?.[1].trim() ?? '';
  return { f, name, side: /^(Left|Right) /.exec(name)?.[1] ?? '', base: name.replace(/^(Left|Right) /, '') };
});
function loadObj(f) { // → { V: [x, y, z…] in cm (left, up, front), F: [a, b, c…], VN }
  const V = [], F = [];
  for (const line of fs.readFileSync(path.join(DIR, f), 'utf8').split('\n')) {
    if (line.startsWith('v ')) { const [, x, y, z] = line.split(/\s+/); V.push(x / 10, z / 10, -y / 10); }
    else if (line.startsWith('f ')) { const p = line.trim().split(/\s+/).slice(1).map((s) => parseInt(s, 10) - 1); for (let i = 1; i + 1 < p.length; i++) F.push(p[0], p[i], p[i + 1]); }
  }
  const VN = new Float64Array(V.length);
  for (let i = 0; i < F.length; i += 3) {
    const [a, b, c] = [F[i] * 3, F[i + 1] * 3, F[i + 2] * 3];
    const u = [V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]], v = [V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const k of [a, b, c]) for (let j = 0; j < 3; j++) VN[k + j] += n[j];
  }
  // outward normals: the signed volume tells which way the faces are wound
  let vol = 0;
  for (let i = 0; i < F.length; i += 3) { const [a, b, c] = [F[i] * 3, F[i + 1] * 3, F[i + 2] * 3]; vol += V[a] * (V[b + 1] * V[c + 2] - V[b + 2] * V[c + 1]) - V[a + 1] * (V[b] * V[c + 2] - V[b + 2] * V[c]) + V[a + 2] * (V[b] * V[c + 1] - V[b + 1] * V[c]); }
  if (vol < 0) for (let i = 0; i < VN.length; i++) VN[i] = -VN[i];
  return { V, F, VN };
}
const parts = []; // { id, hu, latin, region, kind } – id is what a particle stores
function gather(list) {
  const out = [];
  for (const def of list) {
    const hit = files.filter((x) => def.re.test(x.base));
    if (!hit.length) { console.warn('  no mesh for', def.re); continue; }
    const id = parts.push({ hu: def.hu, latin: def.latin, region: R[def.region] }) - 1;
    for (const h of hit) out.push({ ...loadObj(h.f), def, part: id, side: h.side, name: h.name });
  }
  return out;
}

// --- rays through a uniform grid of triangles --------------------------------------------------
function rayGrid(meshes, cell) {
  const T = []; for (const m of meshes) for (let i = 0; i < m.F.length; i += 3) for (let k = 0; k < 3; k++) { const v = m.F[i + k] * 3; T.push(m.V[v], m.V[v + 1], m.V[v + 2]); }
  const n = T.length / 9, tri = Float64Array.from(T), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < tri.length; i++) { lo[i % 3] = Math.min(lo[i % 3], tri[i]); hi[i % 3] = Math.max(hi[i % 3], tri[i]); }
  const dim = lo.map((l, j) => Math.floor((hi[j] - l) / cell) + 1), cells = new Map();
  for (let t = 0; t < n; t++) {
    const a = [0, 1, 2].map((j) => Math.floor((Math.min(tri[9 * t + j], tri[9 * t + 3 + j], tri[9 * t + 6 + j]) - lo[j]) / cell));
    const b = [0, 1, 2].map((j) => Math.floor((Math.max(tri[9 * t + j], tri[9 * t + 3 + j], tri[9 * t + 6 + j]) - lo[j]) / cell));
    for (let x = a[0]; x <= b[0]; x++) for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) { const k = x + dim[0] * (y + dim[1] * z); let c = cells.get(k); if (!c) cells.set(k, (c = [])); c.push(t); }
  }
  const hitTri = (t, ox, oy, oz, dx, dy, dz) => {
    const o = 9 * t, ax = tri[o], ay = tri[o + 1], az = tri[o + 2], e1x = tri[o + 3] - ax, e1y = tri[o + 4] - ay, e1z = tri[o + 5] - az, e2x = tri[o + 6] - ax, e2y = tri[o + 7] - ay, e2z = tri[o + 8] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) return Infinity;
    const inv = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) return Infinity;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) return Infinity;
    const d = (e2x * qx + e2y * qy + e2z * qz) * inv; return d > 1e-6 ? d : Infinity;
  };
  return (o, d, max) => { // distance to the first triangle, or Infinity
    const p = [0, 1, 2].map((j) => Math.floor((o[j] - lo[j]) / cell)), st = d.map((v) => (v > 0 ? 1 : -1));
    const tD = d.map((v) => Math.abs(cell / (v || 1e-12)));
    const tM = d.map((v, j) => ((v > 0 ? lo[j] + (p[j] + 1) * cell - o[j] : o[j] - lo[j] - p[j] * cell) / Math.abs(v || 1e-12)));
    for (let t = 0; t <= max;) {
      const j = tM[0] < tM[1] ? (tM[0] < tM[2] ? 0 : 2) : tM[1] < tM[2] ? 1 : 2, next = tM[j];
      if (p[0] >= 0 && p[1] >= 0 && p[2] >= 0 && p[0] < dim[0] && p[1] < dim[1] && p[2] < dim[2]) {
        const c = cells.get(p[0] + dim[0] * (p[1] + dim[1] * p[2]));
        if (c) { let best = Infinity; for (const k of c) best = Math.min(best, hitTri(k, o[0], o[1], o[2], d[0], d[1], d[2])); if (best <= next + 1e-9) return best <= max ? best : Infinity; }
      } else if ([0, 1, 2].every((q) => (p[q] < 0 && st[q] < 0) || (p[q] >= dim[q] && st[q] > 0) ? false : true) === false) return Infinity;
      t = next; p[j] += st[j]; tM[j] += tD[j];
    }
    return Infinity;
  };
}
const HEMI = Array.from({ length: 48 }, (_, i) => { const u = (i + 0.5) / 48, phi = i * 2.399963, r = Math.sqrt(u); return [Math.cos(phi) * r, Math.sin(phi) * r, Math.sqrt(1 - u)]; });
function openness(ray, p, n, rays, max) { // cosine-weighted: 0 sealed in, 1 free
  const up = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let t = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]]; const l = Math.hypot(...t); t = t.map((v) => v / l);
  const b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]];
  const o = p.map((v, j) => v + n[j] * 0.04);
  let free = 0, soft = 0;
  for (let i = 0; i < rays; i++) {
    const h = HEMI[Math.floor((i * 48) / rays)], d = [0, 1, 2].map((j) => t[j] * h[0] + b[j] * h[1] + n[j] * h[2]);
    const hit = ray(o, d, max); if (hit === Infinity) { free++; soft++; } else soft += (hit / max) ** 0.7 * 0.8;
  }
  return [free / rays, soft / rays];
}

// --- sampling: many candidates, then the evenly spread ones in an order that stays even ---------
// every accepted point keeps its distance from all earlier ones; the distance shrinks step by step
function sample(meshes, count, { over = 4, aoMax, seal = 20, cell = 1 } = {}) {
  const ray = rayGrid(meshes, cell), cand = [], tris = []; let total = 0;
  for (const m of meshes) for (let i = 0; i < m.F.length; i += 3) {
    const [a, b, c] = [m.F[i] * 3, m.F[i + 1] * 3, m.F[i + 2] * 3], V = m.V;
    const u = [V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]], v = [V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]];
    const area = 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) * m.def.density;
    if (area > 0) { total += area; tris.push([m, a, b, c, total]); }
  }
  const want = count * over;
  for (let tries = 0; cand.length < want && tries < want * 6; tries++) {
    const x = rand() * total; let l = 0, h = tris.length - 1; while (l < h) { const q = (l + h) >> 1; if (tris[q][4] < x) l = q + 1; else h = q; }
    const [m, a, b, c] = tris[l]; let s = rand(), t = rand(); if (s + t > 1) { s = 1 - s; t = 1 - t; }
    const w = 1 - s - t, p = [0, 1, 2].map((j) => m.V[a + j] * w + m.V[b + j] * s + m.V[c + j] * t);
    let n = [0, 1, 2].map((j) => { const L = (k) => Math.hypot(m.VN[k], m.VN[k + 1], m.VN[k + 2]) || 1; return (m.VN[a + j] / L(a)) * w + (m.VN[b + j] / L(b)) * s + (m.VN[c + j] / L(c)) * t; });
    const L = Math.hypot(...n) || 1; n = n.map((v) => v / L);
    if (openness(ray, p, n, 8, seal)[0] < 0.1) continue; // walled in: the inside of a bone, the brain's side of the skull
    cand.push({ p, n, m, s: 1 / Math.sqrt(m.def.density) });
  }
  const accepted = progressive(cand, count, Math.sqrt(total / count) * 12);
  for (const c of accepted) c.ao = openness(ray, c.p, c.n, 48, aoMax)[1];
  log(`  ${accepted.length} of ${cand.length} candidates`);
  return accepted;
}
function progressive(cand, count, r0) {
  const done = []; let left = cand;
  for (let r = r0; done.length < count && left.length; r *= 0.86) {
    const cell = r, grid = new Map(), key = (p, dx = 0, dy = 0, dz = 0) => (Math.floor(p[0] / cell) + dx + 512) * 1048576 + (Math.floor(p[1] / cell) + dy + 512) * 1024 + Math.floor(p[2] / cell) + dz + 512;
    const put = (c) => { const k = key(c.p); const g = grid.get(k); if (g) g.push(c); else grid.set(k, [c]); };
    done.forEach(put);
    const rest = [];
    for (const c of left) {
      let ok = done.length < count; const rr = (r * c.s) ** 2;
      for (let x = -1; ok && x < 2; x++) for (let y = -1; ok && y < 2; y++) for (let z = -1; ok && z < 2; z++) for (const q of grid.get(key(c.p, x, y, z)) ?? []) if ((q.p[0] - c.p[0]) ** 2 + (q.p[1] - c.p[1]) ** 2 + (q.p[2] - c.p[2]) ** 2 < rr) { ok = false; break; }
      if (ok) { done.push(c); put(c); } else rest.push(c);
    }
    left = rest;
  }
  return done;
}

// --- build -----------------------------------------------------------------------------------
log('loading meshes');
const bones = gather(BONES_LIST), brain = gather(BRAIN_LIST), heart = gather(HEART_LIST);
// the heart's great vessels are cut just beyond the heart
for (const m of heart) if (m.def.region === 'aorta' || m.def.region === 'cava') {
  const keep = []; for (let i = 0; i < m.F.length; i += 3) { const y = m.V[m.F[i] * 3 + 1]; if (y > 115 && y < 134.5) keep.push(m.F[i], m.F[i + 1], m.F[i + 2]); } m.F = keep;
}
const verts = (ms, f = () => true) => { const o = []; for (const m of ms) for (let i = 0; i < m.V.length; i += 3) { const p = [m.V[i], m.V[i + 1], m.V[i + 2]]; if (f(p)) o.push(p); } return o; };
const mean = (ps) => [0, 1, 2].map((j) => ps.reduce((a, p) => a + p[j], 0) / ps.length);
const byName = (re) => bones.filter((m) => re.test(m.name));
const ext = (ps, j) => [Math.min(...ps.map((p) => p[j])), Math.max(...ps.map((p) => p[j]))];

const all = verts(bones); let top = -1e9, sole = 1e9; for (const p of all) { top = Math.max(top, p[1]); sole = Math.min(sole, p[1]); }
const mid = [0, (top + sole) / 2, 7]; // the body's centre (cm, atlas frame)
const toW = (p) => p.map((v, j) => (v - mid[j]) * UNIT);
log(`height ${(top - sole).toFixed(1)} cm, ${bones.length} bones, ${brain.length} brain, ${heart.length} heart meshes`);

// joints, measured on the bones themselves
const J = {};
for (const [S, side] of [['L', 'Left'], ['R', 'Right']]) {
  const h = verts(byName(new RegExp(`^${side} humerus$`))), [y0, y1] = ext(h, 1), f = verts(byName(new RegExp(`^${side} femur$`))), [f0] = ext(f, 1);
  const head = h.filter((p) => p[1] > y1 - 3.5); J[`shoulder${S}`] = mean(head); J[`elbow${S}`] = mean(h.filter((p) => p[1] < y0 + 2.2)); J[`knee${S}`] = mean(f.filter((p) => p[1] < f0 + 4));
}
const at = mean(verts(byName(/^Atlas$/))), jawV = verts(byName(/^Mandible$/)), jy = ext(jawV, 1)[1];
J.neck = [0, at[1], at[2] + 0.4]; J.jaw = [0, mean(jawV.filter((p) => p[1] > jy - 1.2))[1], mean(jawV.filter((p) => p[1] > jy - 1.2))[2]];
J.lumbar = mean(verts(byName(/^Fifth lumbar vertebra$/))); J.lumbar[0] = 0; J.sole = [0, sole, mean(verts(bones.filter((m) => m.def.region === 'feet')))[2] - 3];
const brainC = mean(verts(brain)); J.head = [0, brainC[1], brainC[2]];
const heartC = mean(verts(heart.filter((m) => m.def.region === 'ventricles' || m.def.region === 'atria'))); J.heart = heartC;

// landmarks for the nerves
const disks = bones.filter((m) => /^Intervertebral disk of/.test(m.name)).map((m) => {
  const v = verts([m]); const w = /of (?:(\w+) (\w)\w+ vertebra|axis)/.exec(m.name);
  const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
  return { level: w[1] ? w[2].toUpperCase() + (ORD.indexOf(w[1]) + 1) : 'C2', centre: mean(v), back: ext(v, 2)[0] };
}).sort((a, b) => b.centre[1] - a.centre[1]);
const ribs = { L: [], R: [] }, fingers = { L: [], R: [] }, toes = { L: [], R: [] };
const ORDN = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
for (const [S, side] of [['L', 'Left'], ['R', 'Right']]) {
  for (const o of ORDN) { // the middle line of each rib: average its vertices in slices around the chest
    const v = verts(byName(new RegExp(`^${side} ${o} rib$`))), slices = new Map();
    for (const p of v) { const a = Math.atan2(Math.abs(p[0]), -(p[2] - 8)), k = Math.round(a / 0.16); (slices.get(k) ?? slices.set(k, []).get(k)).push(p); }
    ribs[S].push([...slices.keys()].sort((a, b) => a - b).filter((k) => slices.get(k).length > 5).map((k) => mean(slices.get(k))));
  }
  for (const n of ['thumb', 'index finger', 'middle finger', 'ring finger', 'little finger']) { const v = verts(byName(new RegExp(`^Distal phalanx of ${side.toLowerCase()} ${n}$`))); const y = ext(v, 1)[0]; fingers[S].push(mean(v.filter((p) => p[1] < y + 0.6))); }
  for (const n of ['big toe', 'second toe', 'third toe', 'fourth toe', 'little toe']) { const v = verts(byName(new RegExp(`^Distal phalanx of ${side.toLowerCase()} ${n}$`))); const z = ext(v, 2)[1]; toes[S].push(mean(v.filter((p) => p[2] > z - 0.6))); }
}
const nerves = buildNerves({ disks, ribs, fingers, toes }, rand);
const NERVE_PART = Object.fromEntries([['cord', 'Gerincvelő', 'Medulla spinalis'], ['armNerves', 'A kar idegei', 'Plexus brachialis'], ['trunkNerves', 'Bordaközi ideg', 'Nervus intercostalis'], ['legNerves', 'A láb idegei', 'Plexus lumbosacralis']]
  .map(([k, hu, latin]) => [k, parts.push({ hu, latin, region: R[k] }) - 1]));
const SPACE = parts.push({ hu: '', latin: '', region: R.space }) - 1;

// which bones of the rig carry a point (all in atlas cm)
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const c7 = verts(byName(/^Seventh cervical vertebra$/)), yNeck = mean(c7)[1];
const spineSkin = (y) => (y > J.lumbar[1] + 25 ? [BONES.torso, BONES.head, smooth(yNeck - 1, J.neck[1] + 1.5, y)] : [BONES.pelvis, BONES.torso, smooth(J.lumbar[1] - 4, J.lumbar[1] + 7, y)]);
function skinOf(kind, p) {
  const S = p[0] >= 0 ? 'L' : 'R', one = (b) => [BONES[b], BONES[b], 0];
  switch (kind) {
    case 'neck': case 'spine': return spineSkin(p[1]);
    case 'upperArm': case 'foreArm': case 'thigh': case 'shin': return one(kind + S);
    case 'nerve': {
      const ax = Math.abs(p[0]), sh = J[`shoulder${S}`], el = J[`elbow${S}`];
      if (ax < 4 && p[1] > 84) return spineSkin(p[1]);
      if (ax > 12.5 && p[1] < sh[1] + 3 && ax > sh[0] * Math.sign(sh[0]) - 6 && !(p[1] < 98 && ax < 17)) return p[1] > el[1] + 8 ? [BONES.torso, BONES[`upperArm${S}`], smooth(11, 16.5, ax)] : [BONES[`upperArm${S}`], BONES[`foreArm${S}`], smooth(el[1] + 3.5, el[1] - 3.5, p[1])];
      return p[1] > 96 ? one('torso') : one('pelvis');
    }
    default: return one(kind);
  }
}
const pt = (p, n, ao, kind, part, pathCm = -1, skin = [BONES.still, BONES.still, 0]) => ({ p, n, ao, kind, part, path: pathCm, skin });
const fromMesh = (c, kind, pathOf) => pt(toW(c.p), c.n, c.ao, kind, c.m.part, pathOf?.(c.p) ?? -1, skinOf(c.m.def.skin, c.p));

log('sampling the bones');
const nBone = Math.round(N * 0.68), nNerve = Math.round(N * 0.1), nBrain = Math.round(N * 0.085), nHeart = Math.round(N * 0.045), nDust = Math.round(N * 0.045), nFloor = N - nBone - nNerve - nBrain - nHeart - nDust;
const B = sample(bones, nBone, { aoMax: 7 }).map((c) => fromMesh(c, KIND.bone));
log('sampling the brain');
const BR_N = Math.round(N * 0.94), HT_N = Math.round(N * 0.93);
const stem = [0, 149, 6];
const brainPts = sample(brain, BR_N, { over: 3, aoMax: 2.2, seal: 12, cell: 0.4 }).map((c) => fromMesh(c, KIND.brain, (p) => Math.hypot(p[0] - stem[0], p[1] - stem[1], p[2] - stem[2])));
log('sampling the heart');
const kindOf = { muscle: KIND.heart, artery: KIND.artery, vein: KIND.vein }, sa = [-1.5, 128, 12];
const heartPts = sample(heart, HT_N, { over: 3, aoMax: 3, seal: 14, cell: 0.4 }).map((c) => { const q = fromMesh(c, kindOf[c.m.def.kind], (p) => Math.hypot(p[0] - sa[0], p[1] - sa[1], p[2] - sa[2])); return q; });

log('nerves');
function nervePoints(list, count) {
  const total = list.reduce((a, n) => a + n.len * (n.main ? 1 + n.r * 3 : 1), 0), out = [], acc = []; let s = 0;
  for (const n of list) { s += n.len * (n.main ? 1 + n.r * 3 : 1); acc.push(s); }
  while (out.length < count) {
    const x = rand() * total, n = list[acc.findIndex((a) => a >= x)]; let d = rand() * n.len, i = 1, l = 0;
    for (; i < n.pts.length - 1; i++) { l = Math.hypot(...[0, 1, 2].map((j) => n.pts[i][j] - n.pts[i - 1][j])); if (d < l) break; d -= l; }
    l = Math.hypot(...[0, 1, 2].map((j) => n.pts[i][j] - n.pts[i - 1][j])) || 1; const t = Math.min(1, d / l), u = rand() * 2 - 1, f = rand() * 6.2832, q = Math.sqrt(1 - u * u), r = n.r * Math.sqrt(rand());
    const nn = [q * Math.cos(f), u, q * Math.sin(f)], p = [0, 1, 2].map((j) => n.pts[i - 1][j] + (n.pts[i][j] - n.pts[i - 1][j]) * t + nn[j] * r);
    let start = n.start; for (let k = 1; k < i; k++) start += Math.hypot(...[0, 1, 2].map((j) => n.pts[k][j] - n.pts[k - 1][j]));
    out.push(pt(toW(p), nn, n.main ? 1 : 0.62, KIND.nerve, NERVE_PART[n.region], start + d, skinOf('nerve', p)));
  }
  return out;
}
const mainNerves = nervePoints(nerves.filter((n) => n.main), nNerve);

const halfH = ((top - sole) / 2) * UNIT;
const dust = (count, spread) => Array.from({ length: count }, () => { // motes, thicker toward the middle
  const u = rand() * 2 - 1, f = rand() * 6.2832, q = Math.sqrt(1 - u * u), r = 0.35 + 0.65 * Math.cbrt(rand());
  return pt([q * Math.cos(f) * r * spread[0], u * r * spread[1], q * Math.sin(f) * r * spread[2]], [0, 1, 0], 0.2 + 0.8 * rand() ** 3, KIND.dust, SPACE);
});
const floor = Array.from({ length: nFloor }, () => {
  const r = -Math.log(1 - rand() * 0.985) * 1.15, a = rand() * 6.2832;
  return pt([Math.cos(a) * r * 1.25, -halfH - 0.02, Math.sin(a) * r + 0.2], [0, 1, 0], Math.min(1, 0.95 * Math.exp(-r * 0.55) + 0.05), KIND.floor, SPACE);
});
// groups woven together so each keeps its share in every prefix
const weave = (...groups) => groups.flatMap((g) => g.map((p, i) => ({ p, k: (i + 0.5) / g.length }))).sort((a, b) => a.k - b.k).map((x) => x.p);
const skeleton = weave(B, mainNerves, brainPts.slice(0, nBrain), heartPts.slice(0, nHeart), dust(nDust, [9, 11, 7]), floor);

// a structure laid on the skeleton's slots: points that exist in both keep their slot; within each
// block the others are matched by height, then left to right, so the matter flows instead of jumping
function match(points, keep) {
  const out = new Array(N);
  const slotOf = new Map(); skeleton.forEach((p, i) => slotOf.set(p, i));
  const free = [];
  for (const p of points) { const s = keep(p); if (s != null && !out[s]) out[s] = p; else free.push(p); }
  const order = (get) => (a, b) => Math.round(get(b)[1] * 2.5) - Math.round(get(a)[1] * 2.5) || get(a)[0] - get(b)[0];
  for (let b = 0, f = 0; b < N; b += BLOCK) {
    const slots = []; for (let i = b; i < Math.min(N, b + BLOCK); i++) if (!out[i]) slots.push(i);
    const take = free.slice(f, f + slots.length); f += slots.length;
    slots.sort((x, y) => order((i) => skeleton[i].p)(x, y)); take.sort(order((p) => p.p));
    slots.forEach((s, i) => { out[s] = take[i]; });
  }
  return out;
}
const slot = new Map(skeleton.map((p, i) => [p, i]));
// the brain and the heart fill the stage: scaled up about their own centre
const enlarge = (pts, c, scale) => { const w = toW(c); const m = new Map(); const o = pts.map((p) => { const q = { ...p, p: p.p.map((v, j) => (v - w[j]) * scale), skin: [BONES.still, BONES.still, 0] }; m.set(q, slot.get(p)); return q; }); return [o, m]; };
const [bigBrain, brainSlot] = enlarge(brainPts, brainC, 6);
const [bigHeart, heartSlot] = enlarge(heartPts, [heartC[0], heartC[1] + 1.2, heartC[2]], 8.2);
// the nerve view: the finest branches, and the skeleton only as a breath of itself
const ghostN = Math.round(N * 0.2), fine = nervePoints(nerves, N - nNerve - nBrain - nHeart - nDust - nFloor - ghostN);
const ghost = B.slice(0, ghostN).map((p) => { const q = { ...p, kind: KIND.ghost }; slot.set(q, slot.get(p)); return q; });
const same = skeleton.filter((p) => p.kind !== KIND.bone);

const V = (arr) => arr.map((v) => v.map((x) => +x.toFixed(4)));
const out = {
  skeleton,
  brain: match(weave(bigBrain, dust(N - BR_N, [10, 8, 8])), (p) => brainSlot.get(p)),
  heart: match(weave(bigHeart, dust(N - HT_N, [9, 9, 7])), (p) => heartSlot.get(p)),
  nerves: match(weave(same, fine, ghost), (p) => slot.get(p)),
};
fs.mkdirSync(OUT, { recursive: true });
for (const [name, pts] of Object.entries(out)) {
  if (pts.length !== N || pts.some((p) => !p)) throw new Error(`${name}: ${pts.filter(Boolean).length} points`);
  for (const [part, a, b] of [['base', 0, BASE], ['full', BASE, N]]) {
    const z = gzipSync(encodeFormation(pts.slice(a, b)), { level: 9 });
    fs.writeFileSync(new URL(`${name}.${part}.bin`, OUT), z); log(name, part, (z.length / 1024).toFixed(0), 'KB');
  }
}
const joints = Object.fromEntries(Object.entries(J).map(([k, v]) => [k, toW(v).map((x) => +x.toFixed(4))]));
const count = (pts) => { const c = {}; for (const p of pts) { const k = REGIONS[parts[p.part].region].key; c[k] = (c[k] ?? 0) + 1; } return c; };
fs.writeFileSync(new URL('figure.json', OUT), JSON.stringify({
  source: 'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International', total: N, base: BASE,
  halfHeight: +halfH.toFixed(3), joints, regions: REGIONS.map(({ key, hu, latin }) => ({ key, hu, latin })), parts: parts.map((p) => [p.hu, p.latin, p.region]),
  counts: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, count(v)])),
}, null, 1));
log('joints', JSON.stringify(joints));
