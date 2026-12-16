// The file format of the star clouds in assets/figure (written by tools/bakeFigure.mjs, read by
// the engine). One plane per property, little-endian, 15 bytes a particle:
//   position 3×int16 (±16 units) · path uint16 (cm × 100, 65535 = none) · normal 2×int8
//   (octahedral) · openness uint8 · kind uint8 · part uint8 · bones uint8 (a | b << 4) · weight uint8
export const KIND = { brain: 0, bone: 1, nerve: 2, dust: 3, floor: 4, heart: 5, artery: 6, vein: 7, ghost: 8 };
export const STRIDE = 15;
const RANGE = 16;

const sgn = (v) => (v < 0 ? -1 : 1);
function octEncode([x, y, z]) {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / s, v = y / s;
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * sgn(u), (1 - Math.abs(u)) * sgn(v)];
  return [Math.round(u * 127), Math.round(v * 127)];
}
function octDecode(u, v, out, o) {
  let x = u / 127, y = v / 127;
  const z = 1 - Math.abs(x) - Math.abs(y);
  if (z < 0) [x, y] = [(1 - Math.abs(y)) * sgn(x), (1 - Math.abs(x)) * sgn(y)];
  const l = Math.hypot(x, y, z) || 1;
  out[o] = x / l; out[o + 1] = y / l; out[o + 2] = z / l;
}

/** @param {{ p: number[], n: number[], ao: number, kind: number, part: number, path: number, skin: number[] }[]} pts */
export function encodeFormation(pts) {
  const n = pts.length, buf = new ArrayBuffer(n * STRIDE);
  const pos = new Int16Array(buf, 0, 3 * n), path = new Uint16Array(buf, 6 * n, n), nor = new Int8Array(buf, 8 * n, 2 * n);
  const [ao, kind, part, bones, weight] = [0, 1, 2, 3, 4].map((k) => new Uint8Array(buf, (10 + k) * n, n));
  pts.forEach((q, i) => {
    for (let j = 0; j < 3; j++) pos[3 * i + j] = Math.max(-32767, Math.min(32767, Math.round((q.p[j] / RANGE) * 32767)));
    path[i] = q.path < 0 ? 65535 : Math.min(65534, Math.round(q.path * 100));
    nor.set(octEncode(q.n), 2 * i);
    ao[i] = Math.round(Math.min(1, Math.max(0, q.ao)) * 255); kind[i] = q.kind; part[i] = q.part;
    bones[i] = q.skin[0] | (q.skin[1] << 4); weight[i] = Math.round(q.skin[2] * 255);
  });
  return new Uint8Array(buf);
}

/** A cloud with room for `total` particles; feed it files in order with `decodeInto`. */
export function emptyCloud(total) {
  return {
    total, count: 0,
    position: new Float32Array(3 * total), path: new Float32Array(total), normal: new Float32Array(3 * total), ao: new Float32Array(total),
    kind: new Uint8Array(total), part: new Uint8Array(total), boneA: new Uint8Array(total), boneB: new Uint8Array(total), weight: new Float32Array(total),
  };
}
export function decodeInto(cloud, buffer) {
  const n = buffer.byteLength / STRIDE, o = cloud.count;
  if (!Number.isInteger(n) || o + n > cloud.total) throw new Error('bad formation file');
  const pos = new Int16Array(buffer, 0, 3 * n), path = new Uint16Array(buffer, 6 * n, n), nor = new Int8Array(buffer, 8 * n, 2 * n);
  const [ao, kind, part, bones, weight] = [0, 1, 2, 3, 4].map((k) => new Uint8Array(buffer, (10 + k) * n, n));
  for (let i = 0; i < 3 * n; i++) cloud.position[3 * o + i] = (pos[i] / 32767) * RANGE;
  for (let i = 0; i < n; i++) {
    const t = o + i;
    cloud.path[t] = path[i] === 65535 ? -1 : path[i] / 100;
    octDecode(nor[2 * i], nor[2 * i + 1], cloud.normal, 3 * t);
    cloud.ao[t] = ao[i] / 255; cloud.kind[t] = kind[i]; cloud.part[t] = part[i];
    cloud.boneA[t] = bones[i] & 15; cloud.boneB[t] = bones[i] >> 4; cloud.weight[t] = weight[i] / 255;
  }
  cloud.count += n;
  return cloud;
}
