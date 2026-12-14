// A standing human skeleton as a point cloud, built around the brain from brainShape.js
// (the brain sits at the origin, about ±1.6 × ±1.1 × ±1.2, facing +z). Pure and deterministic.
// The body is laid out in centimetres from the top of the head (y down is negative), then scaled.
import { mulberry32 } from './brainShape.js';

const K = 0.15; // units per cm
const TOP = 1.45; // skull top in brain units
const P = (x, y, z) => [x * K, TOP + y * K, z * K];

export const SKELETON = { top: TOP, bottom: TOP - 182 * K, halfWidth: 4.6 };
export const PARTS = { skull: 0, jaw: 1, spine: 2, ribs: 3, shoulders: 4, arms: 5, hands: 6, pelvis: 7, legs: 8, feet: 9 };

const BONE = [0.93, 0.92, 0.87];
const SKULL_DIM = 0.62; // the skull is fainter so the brain shows through

// --- samplers ---------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const norm = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function onSphere(rand) {
  const u = rand() * 2 - 1, phi = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return [s * Math.cos(phi), u, s * Math.sin(phi)];
}

// a long bone from a to b (cm), radius r, with round ends of radius ka / kb
function bone(a, b, r, ka = r * 1.4, kb = r * 1.4) {
  const A = P(...a), B = P(...b);
  const axis = sub(B, A), L = len(axis), d = norm(axis);
  const helper = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = norm(cross(d, helper)), e2 = cross(d, e1);
  const rr = r * K, ra = ka * K, rb = kb * K;
  const shaft = L * rr * 2, knobs = (ra * ra + rb * rb) * 3;
  return {
    weight: (shaft + knobs) / (K * K),
    sample(rand) {
      if (rand() < shaft / (shaft + knobs)) {
        const t = rand(), ang = rand() * Math.PI * 2;
        const c = Math.cos(ang) * rr, s = Math.sin(ang) * rr;
        return [A[0] + axis[0] * t + e1[0] * c + e2[0] * s, A[1] + axis[1] * t + e1[1] * c + e2[1] * s,
          A[2] + axis[2] * t + e1[2] * c + e2[2] * s];
      }
      const end = rand() < (ra * ra) / (ra * ra + rb * rb);
      const C = end ? A : B, R = end ? ra : rb, v = onSphere(rand);
      return [C[0] + v[0] * R, C[1] + v[1] * R, C[2] + v[2] * R];
    },
  };
}

// a curve through points (cm), thickness r
function curve(fn, r, steps = 24) {
  let L = 0;
  for (let i = 0; i < steps; i++) L += len(sub(P(...fn((i + 1) / steps)), P(...fn(i / steps))));
  return {
    weight: (L / K) * r * 2,
    sample(rand) {
      const c = P(...fn(rand())), v = onSphere(rand);
      return [c[0] + v[0] * r * K, c[1] + v[1] * r * K, c[2] + v[2] * r * K];
    },
  };
}

// a flat triangle plate (cm)
function plate(a, b, c, thick = 0.6) {
  const A = P(...a), B = P(...b), C = P(...c);
  const area = len(cross(sub(B, A), sub(C, A))) / 2 / (K * K);
  return {
    weight: area * 0.35,
    sample(rand) {
      let u = rand(), v = rand();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const j = (rand() - 0.5) * thick * K;
      return [A[0] + (B[0] - A[0]) * u + (C[0] - A[0]) * v + j, A[1] + (B[1] - A[1]) * u + (C[1] - A[1]) * v,
        A[2] + (B[2] - A[2]) * u + (C[2] - A[2]) * v + j];
    },
  };
}

// --- skull (brain units, around the brain) -----------------------------------
const EYES = [[-0.62, -0.42], [0.62, -0.42]];
function skullSampler(rand) {
  for (;;) {
    const u = rand();
    if (u < 0.62) {
      // cranium: ellipsoid shell enclosing the brain, open below and at the face
      const v = onSphere(rand), t = 1 + rand() * 0.05;
      const x = v[0] * 1.82 * t, y = 0.1 + v[1] * 1.38 * t, z = v[2] * 1.52 * t;
      if (y < -0.95) continue;
      if (z > 0.55 && y < -0.2) continue; // the face takes over here
      return [x, y, z];
    }
    if (u < 0.9) {
      // face: a curved mask from the brow down to the upper teeth
      const s = rand() * 2 - 1, t = rand();
      const w = 1.5 - 0.55 * t;
      const x = s * w, y = -0.2 - t * 1.3, z = 1.42 - s * s * 0.75 - t * 0.2;
      const eye = EYES.some(([ex, ey]) => (x - ex) ** 2 + (y - ey) ** 2 < 0.34 ** 2);
      const nose = Math.abs(x) < 0.2 * (1 - (y + 0.75) / -0.35) && y < -0.75 && y > -1.1;
      if (eye || nose) continue;
      return [x, y, z + (rand() - 0.5) * 0.05];
    }
    // eye-socket rims
    const [ex, ey] = EYES[rand() < 0.5 ? 0 : 1], a = rand() * Math.PI * 2;
    return [ex + Math.cos(a) * 0.36, ey + Math.sin(a) * 0.36, 1.3 - Math.abs(ex) * 0.2];
  }
}
function jawSampler(rand) {
  if (rand() < 0.7) {
    // mandible: U from one jaw angle round the chin to the other, a band 0.3 high
    const a = (rand() * 2 - 1) * 1.45;
    const x = Math.sin(a) * 1.25, z = -0.15 + Math.cos(a) * 1.45;
    const y = -1.95 + Math.abs(a) * 0.12 + rand() * 0.3;
    return [x, y, z];
  }
  if (rand() < 0.6) {
    // teeth: two rows of small blobs
    const a = (rand() * 2 - 1) * 1.05, upper = rand() < 0.5;
    return [Math.sin(a) * 1.0, upper ? -1.5 + rand() * 0.1 : -1.68 + rand() * 0.1, 0.05 + Math.cos(a) * 1.25];
  }
  // rami: up from the jaw angles to the skull
  const side = rand() < 0.5 ? -1 : 1, t = rand();
  return [side * (1.3 + t * 0.12), -1.8 + t * 0.9, -0.15 - t * 0.1];
}

// --- body ------------------------------------------------------------------
function bodyParts() {
  const parts = [];
  const add = (part, s) => parts.push({ part, ...s });

  // spine: 7 neck, 12 chest, 5 lower-back vertebrae with a gentle S-curve, then the sacrum
  const spineZ = (y) => -4 + 1.2 * Math.sin(((y + 22) / 62) * Math.PI * 2.1);
  const verts = [];
  for (let k = 0; k < 24; k++) {
    const y = k < 7 ? -22 - k * 1.7 : k < 19 ? -34 - (k - 7) * 2.55 : -65 - (k - 19) * 3.6;
    const r = k < 7 ? 1.3 : k < 19 ? 1.7 + (k - 7) * 0.06 : 2.5;
    verts.push([y, r]);
  }
  for (const [y, r] of verts) {
    const z = spineZ(y);
    add(PARTS.spine, bone([0, y + 0.6, z], [0, y - 0.6, z], r, r, r));
    add(PARTS.spine, bone([0, y, z - r], [0, y - 1.2, z - r - 2.4], 0.35, 0.4, 0.5)); // spinous process
  }
  add(PARTS.spine, plate([-5, -84, -6], [5, -84, -6], [0, -100, -8], 1.2)); // sacrum

  // ribs: 12 pairs from the spine round to the front; 1–7 reach the sternum, 11–12 float
  const halfW = [6, 8.5, 10.5, 12, 13, 13.5, 13.5, 13.2, 12.6, 11.8, 10.5, 9];
  const reach = [1, 1, 1, 1, 1, 1, 1, 0.82, 0.76, 0.7, 0.5, 0.42];
  for (let k = 0; k < 12; k++) {
    const yb = -35.5 - k * 2.6, depth = 5 + halfW[k] * 0.55;
    for (const side of [-1, 1]) {
      add(PARTS.ribs, curve((t) => {
        const th = t * Math.PI * reach[k];
        return [side * halfW[k] * Math.sin(th), yb - 9 * (th / Math.PI), -4 + ((1 - Math.cos(th)) / 2) * (depth + 4)];
      }, 0.45));
    }
  }
  add(PARTS.ribs, bone([0, -35, 9.5], [0, -57, 8.5], 1.1, 1.3, 0.8)); // sternum

  for (const s of [-1, 1]) {
    // shoulder girdle
    add(PARTS.shoulders, bone([s * 1.5, -34, 8], [s * 22, -33, 0], 0.7, 0.9, 1.1)); // clavicle
    add(PARTS.shoulders, plate([s * 9, -36, -7], [s * 21, -35, -3], [s * 12, -55, -7])); // scapula
    // arm
    add(PARTS.arms, bone([s * 23, -35, -1], [s * 25, -64, -2], 1.2, 2.2, 1.7)); // humerus
    add(PARTS.arms, bone([s * 25.5, -65, -0.5], [s * 27.5, -90, 2], 0.8, 0.9, 1.0)); // radius
    add(PARTS.arms, bone([s * 24.5, -65, -3], [s * 26, -90, 0], 0.8, 1.1, 0.8)); // ulna
    // hand: wrist, four fingers, thumb (palm faces the thigh)
    add(PARTS.hands, bone([s * 26.5, -91, 0.5], [s * 26.5, -94, 1.5], 1.4, 1.4, 1.4));
    for (let f = 0; f < 4; f++) {
      const z = -1.2 + f * 1.3, L = [9.5, 11, 10.5, 9][f];
      add(PARTS.hands, bone([s * 26.8, -94.5, z], [s * 26.4, -94.5 - L, z + 0.4], 0.45, 0.6, 0.4));
    }
    add(PARTS.hands, bone([s * 26, -93, 3], [s * 25, -101, 6.5], 0.5, 0.6, 0.4));
    // pelvis: iliac wing, hip socket, pubis, ischium
    add(PARTS.pelvis, plate([s * 4, -80, -5], [s * 15, -82, 1], [s * 9, -95, 0], 1));
    add(PARTS.pelvis, plate([s * 4, -80, -5], [s * 9, -95, 0], [s * 5, -92, -6], 1));
    add(PARTS.pelvis, bone([s * 10, -95, 1], [s * 1, -98, 6], 1.2, 2.3, 1.0));
    add(PARTS.pelvis, bone([s * 8.5, -96, -1], [s * 7, -102, -2], 1.3, 1.3, 1.6));
    // leg
    add(PARTS.legs, bone([s * 10.5, -95, 0.5], [s * 14, -97.5, 0], 1.2, 2.3, 1.4)); // femoral neck
    add(PARTS.legs, bone([s * 14, -97.5, 0], [s * 10, -138, 1], 1.5, 1.6, 2.4)); // femur
    add(PARTS.legs, bone([s * 10, -137, 4.2], [s * 10, -139.5, 4.2], 1.3, 1.3, 1.3)); // kneecap
    add(PARTS.legs, bone([s * 10, -141, 1], [s * 9.8, -176, 0], 1.3, 2.1, 1.5)); // tibia
    add(PARTS.legs, bone([s * 12.6, -142, -1], [s * 12.4, -175.5, -1], 0.6, 0.9, 1.0)); // fibula
    // foot: heel, arch, five toes
    add(PARTS.feet, bone([s * 10, -179.5, -3], [s * 10.5, -178.5, 5], 1.5, 2.0, 1.4));
    for (let t = 0; t < 5; t++) {
      const x = s * (8 + t * 1.3);
      add(PARTS.feet, bone([x, -179, 5], [x + s * 0.4, -181.5, 13.5 - t * 0.6], 0.45, 0.6, 0.5));
      add(PARTS.feet, bone([x + s * 0.4, -181.5, 14 - t * 0.6], [x + s * 0.5, -181.6, 17 - t * 0.9], 0.4, 0.45, 0.45));
    }
  }
  return parts;
}

export function generateSkeleton(count, seed = 1) {
  const rand = mulberry32(seed);
  const positions = new Float32Array(3 * count);
  const colors = new Float32Array(3 * count);
  const scatter = new Float32Array(3 * count);
  const part = new Uint8Array(count);

  const body = bodyParts();
  const bodyWeight = body.reduce((a, p) => a + p.weight, 0);
  const nSkull = Math.round(count * 0.17), nJaw = Math.round(count * 0.04);
  const nBody = count - nSkull - nJaw;
  // deterministic allocation: each part gets its share, the rounding rest goes to the first parts
  const shares = body.map((p) => Math.max(1, Math.floor((p.weight / bodyWeight) * nBody)));
  let rest = nBody - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0; i = (i + 1) % shares.length, rest--) shares[i]++;
  for (let i = 0; rest < 0; i = (i + 1) % shares.length) if (shares[i] > 1) { shares[i]--; rest++; }

  let i = 0;
  const put = (pos, id, dim = 1) => {
    positions.set(pos, 3 * i);
    part[i] = id;
    const j = (0.82 + rand() * 0.18) * dim;
    colors[3 * i] = Math.min(1, BONE[0] * j);
    colors[3 * i + 1] = Math.min(1, BONE[1] * j);
    colors[3 * i + 2] = Math.min(1, BONE[2] * j);
    const v = onSphere(rand), r = 14 + rand() * 9;
    scatter[3 * i] = v[0] * r;
    scatter[3 * i + 1] = -11 + v[1] * r;
    scatter[3 * i + 2] = v[2] * r;
    i++;
  };
  for (let k = 0; k < nSkull; k++) put(skullSampler(rand), PARTS.skull, SKULL_DIM);
  for (let k = 0; k < nJaw; k++) put(jawSampler(rand), PARTS.jaw, SKULL_DIM);
  body.forEach((p, b) => { for (let k = 0; k < shares[b]; k++) put(p.sample(rand), p.part); });
  return { positions, colors, scatter, part };
}
