// Procedural point cloud shaped like a brain: two hemispheres with gyri,
// a cerebellum and a short brain stem. Pure (no DOM / three), deterministic per seed.

// 12 region colours, sampled from the reference video's "spaces" legend.
export const PALETTE = [
  [1.0, 0.36, 0.32], // red
  [1.0, 0.55, 0.25], // orange
  [1.0, 0.78, 0.3], // amber
  [0.95, 0.92, 0.45], // yellow
  [0.62, 0.9, 0.45], // green
  [0.35, 0.88, 0.7], // mint
  [0.3, 0.82, 0.95], // cyan
  [0.38, 0.6, 1.0], // blue
  [0.55, 0.48, 1.0], // indigo
  [0.75, 0.45, 1.0], // violet
  [1.0, 0.45, 0.8], // pink
  [0.92, 0.92, 0.98], // white
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function generateBrain(count, seed = 1) {
  const rand = mulberry32(seed);
  const positions = new Float32Array(3 * count);
  const colors = new Float32Array(3 * count);
  const scatter = new Float32Array(3 * count);
  const cluster = new Uint8Array(count);

  const nStem = Math.round(count * 0.03);
  const nCerebellum = Math.round(count * 0.08);

  for (let i = 0; i < count; i++) {
    let x, y, z, c;
    if (i < nStem) {
      // brain stem: thin cylinder going down and slightly back
      const a = rand() * Math.PI * 2;
      const r = 0.12 * Math.sqrt(rand());
      const t = rand();
      x = Math.cos(a) * r;
      y = -0.55 - t * 0.53;
      z = -0.35 - t * 0.15 + Math.sin(a) * r;
      c = 11;
    } else if (i < nStem + nCerebellum) {
      // cerebellum: flattened blob, low and at the back
      const u = rand() * 2 - 1, phi = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const shell = 0.75 + 0.25 * rand();
      const fold = 1 + 0.06 * Math.sin(u * 30);
      x = s * Math.cos(phi) * 0.62 * shell;
      y = -0.75 + u * 0.28 * shell * fold;
      z = -0.85 + s * Math.sin(phi) * 0.38 * shell;
      c = 9 + (x > 0 ? 1 : 0);
    } else {
      // cerebrum hemispheres
      const side = rand() < 0.5 ? -1 : 1;
      const u = rand() * 2 - 1; // cos(theta)
      const phi = rand() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const dx = s * Math.cos(phi), dy = u, dz = s * Math.sin(phi);
      const theta = Math.acos(u);
      const gyri = 1 + 0.06 * Math.sin(9 * theta) * Math.sin(7 * phi);
      const shell = (0.82 + 0.18 * rand()) * gyri;
      x = side * 0.8 + dx * 0.75 * shell;
      y = dy * 0.86 * shell + 0.08;
      z = dz * 1.15 * shell;
      // temporal lobe: lower middle bulges down and outward
      if (dy < -0.2 && dz > -0.45 && dz < 0.55) {
        const k = Math.min(1, (-0.2 - dy) / 0.5) * Math.cos(((dz - 0.05) / 0.5) * 1.57);
        y -= 0.16 * k;
        x += side * 0.06 * k;
      }
      // frontal lobe tapers underneath, occipital lobe rises at the back
      if (dz > 0.5 && dy < 0) y += 0.18 * (dz - 0.5) * -dy;
      if (dz < -0.5) y += 0.06 * (-0.5 - dz);
      if (y < -0.7) y = -0.7 + (y + 0.7) * 0.6; // flatten the base
      // keep the medial wall off the midline (longitudinal fissure)
      if (side * x < 0.07) x = side * (0.07 + rand() * 0.05);
      // region colour: front→back bands, top/bottom split
      const band = clamp(Math.floor(((z + 1.2) / 2.4) * 5), 0, 4); // 0 back .. 4 front
      const top = y > 0.15 ? 1 : 0;
      const regions = [7, 6, 4, 2, 0]; // back blue → front red
      c = clamp(regions[band] + top, 0, 11);
    }
    x = clamp(x, -1.6, 1.6);
    y = clamp(y, -1.1, 1.1);
    z = clamp(z, -1.2, 1.2);
    positions[3 * i] = x;
    positions[3 * i + 1] = y;
    positions[3 * i + 2] = z;
    cluster[i] = c;

    const jitter = 0.9 + rand() * 0.2;
    const col = PALETTE[c];
    colors[3 * i] = clamp(col[0] * jitter, 0, 1);
    colors[3 * i + 1] = clamp(col[1] * jitter, 0, 1);
    colors[3 * i + 2] = clamp(col[2] * jitter, 0, 1);

    const su = rand() * 2 - 1, sphi = rand() * Math.PI * 2, ss = Math.sqrt(1 - su * su);
    const sr = 6 + rand() * 3;
    scatter[3 * i] = ss * Math.cos(sphi) * sr;
    scatter[3 * i + 1] = su * sr;
    scatter[3 * i + 2] = ss * Math.sin(sphi) * sr;
  }
  return { positions, colors, scatter, cluster };
}

// Spinal column hanging from the brain stem: 7 neck, 12 chest and 5 lower-back vertebrae,
// each a body + vertebral arch + spinous process (points back) + two transverse processes,
// with the glowing spinal cord running through the canal. Front of the brain is +z.
export const SPINE = { top: -1.05, bottom: -4.15, vertebrae: 24 };
const SPINE_GROUPS = [
  { n: 7, h: 0.8, s0: 0.55, s1: 0.75 }, // cervical
  { n: 12, h: 1.0, s0: 0.8, s1: 1.05 }, // thoracic
  { n: 5, h: 1.25, s0: 1.15, s1: 1.4 }, // lumbar
];
const BONE = [0.93, 0.92, 0.88];
const CORD = PALETTE[6];

export function generateSpine(count, seed = 1) {
  const rand = mulberry32(seed);
  const positions = new Float32Array(3 * count);
  const colors = new Float32Array(3 * count);
  const scatter = new Float32Array(3 * count);
  const vertebra = new Uint8Array(count);

  // vertebra centres and sizes along the column
  const verts = [];
  const totalH = SPINE_GROUPS.reduce((a, g) => a + g.n * g.h, 0);
  const unit = (SPINE.top - SPINE.bottom) / totalH;
  let y = SPINE.top;
  for (const g of SPINE_GROUPS) {
    for (let k = 0; k < g.n; k++) {
      const seg = g.h * unit;
      verts.push({ y: y - seg / 2, seg, s: g.s0 + ((g.s1 - g.s0) * k) / Math.max(1, g.n - 1) });
      y -= seg;
    }
  }
  // gentle S-curve: neck forward, chest back, lower back forward
  const curve = (t) => -0.5 + 0.07 * Math.sin(t * Math.PI * 2.2 + 0.4) - 0.04 * t;
  const tOf = (yy) => (SPINE.top - yy) / (SPINE.top - SPINE.bottom);

  const nCord = Math.round(count * 0.12);
  for (let i = 0; i < count; i++) {
    let x, yy, z, col;
    if (i < nCord) {
      const t = rand();
      yy = SPINE.top - t * (SPINE.top - SPINE.bottom) * 0.97;
      const v = verts.find((q) => Math.abs(q.y - yy) <= q.seg / 2) ?? verts.at(-1);
      const a = rand() * Math.PI * 2, r = 0.022 * Math.sqrt(rand());
      x = Math.cos(a) * r;
      z = curve(t) - 0.15 * v.s + Math.sin(a) * r;
      col = CORD;
      vertebra[i] = 255;
    } else {
      const k = (i - nCord) % verts.length;
      const v = verts[k];
      const s = v.s, cz = curve(tOf(v.y));
      const part = rand();
      if (part < 0.5) {
        // body: short cylinder, mostly its surface
        const a = rand() * Math.PI * 2;
        const r = 0.12 * s * (rand() < 0.75 ? 1 : Math.sqrt(rand()));
        x = Math.cos(a) * r * 1.15;
        z = cz + Math.sin(a) * r;
        yy = v.y + (rand() - 0.5) * v.seg * 0.62;
      } else if (part < 0.62) {
        // arch: ring around the canal
        const a = rand() * Math.PI * 2;
        x = Math.cos(a) * 0.075 * s;
        z = cz - 0.15 * s + Math.sin(a) * 0.06 * s;
        yy = v.y + (rand() - 0.5) * v.seg * 0.35;
      } else if (part < 0.8) {
        // spinous process: backwards and a little down
        const t = rand();
        x = (rand() - 0.5) * 0.025 * s;
        z = cz - (0.2 + t * 0.2) * s;
        yy = v.y - t * 0.09 * s + (rand() - 0.5) * 0.03;
      } else {
        // transverse processes: out to both sides
        const side = rand() < 0.5 ? -1 : 1, t = rand();
        x = side * (0.1 + t * 0.2) * s;
        z = cz - 0.12 * s - t * 0.04 * s + (rand() - 0.5) * 0.02;
        yy = v.y + (rand() - 0.5) * 0.035;
      }
      col = BONE;
      vertebra[i] = k;
    }
    positions[3 * i] = x;
    positions[3 * i + 1] = yy;
    positions[3 * i + 2] = z;
    const jitter = 0.85 + rand() * 0.15;
    colors[3 * i] = clamp(col[0] * jitter, 0, 1);
    colors[3 * i + 1] = clamp(col[1] * jitter, 0, 1);
    colors[3 * i + 2] = clamp(col[2] * jitter, 0, 1);
    const su = rand() * 2 - 1, sphi = rand() * Math.PI * 2, ss = Math.sqrt(1 - su * su);
    const sr = 6 + rand() * 3;
    scatter[3 * i] = ss * Math.cos(sphi) * sr;
    scatter[3 * i + 1] = su * sr - 2;
    scatter[3 * i + 2] = ss * Math.sin(sphi) * sr;
  }
  return { positions, colors, scatter, vertebra };
}
