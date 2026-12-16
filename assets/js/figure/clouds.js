// Loads the star clouds (assets/figure) and keeps them as textures, one set per structure.
import * as THREE from 'three';
import { decodeInto, emptyCloud, KIND } from '../lib/formationCodec.js';
import { BONES } from '../lib/rig.js';

export const WIDTH = 320;
const DIR = new URL('../../figure/', import.meta.url);

async function unzip(res) {
  const raw = await res.arrayBuffer();
  const head = new Uint8Array(raw, 0, 2);
  if (head[0] !== 0x1f || head[1] !== 0x8b) return raw; // the server already unpacked it
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
async function file(name) {
  const res = await fetch(new URL(name, DIR));
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  return unzip(res);
}
export const loadMeta = async () => (await fetch(new URL('figure.json', DIR))).json();

export function toTextures(cloud, regionOf) {
  const rows = Math.ceil(cloud.total / WIDTH), n = WIDTH * rows;
  const pos = new Float32Array(4 * n), att = new Uint8Array(4 * n), skin = new Uint8Array(4 * n);
  for (let i = 0; i < cloud.total; i++) {
    const o = 4 * i;
    pos[o] = cloud.position[3 * i]; pos[o + 1] = cloud.position[3 * i + 1]; pos[o + 2] = cloud.position[3 * i + 2]; pos[o + 3] = cloud.path[i];
    let x = cloud.normal[3 * i], y = cloud.normal[3 * i + 1];
    const z = cloud.normal[3 * i + 2], s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    x /= s; y /= s;
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    att[o] = Math.round((x * 0.5 + 0.5) * 255); att[o + 1] = Math.round((y * 0.5 + 0.5) * 255);
    att[o + 2] = Math.round(cloud.ao[i] * 255); att[o + 3] = cloud.kind[i];
    skin[o] = cloud.boneA[i]; skin[o + 1] = cloud.boneB[i]; skin[o + 2] = Math.round(cloud.weight[i] * 255); skin[o + 3] = regionOf(cloud.part[i]);
  }
  const tex = (data, type) => { const t = new THREE.DataTexture(data, WIDTH, rows, THREE.RGBAFormat, type); t.needsUpdate = true; return t; };
  return { pos: tex(pos, THREE.FloatType), att: tex(att, THREE.UnsignedByteType), skin: tex(skin, THREE.UnsignedByteType) };
}

/** A slow spiral of stars: what everything is gathered from when the page opens. */
export function galaxy(total, space) {
  const c = emptyCloud(total);
  c.count = total;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < total; i++) {
    const r = 1.5 + 13 * Math.sqrt(rnd()), arm = Math.floor(rnd() * 3) * 2.0944;
    const a = arm + Math.log(r) * 2.1 + (rnd() - 0.5) * 1.5 * (0.35 + rnd()), h = (rnd() + rnd() - 1) * 1.7 * Math.exp(-r * 0.12);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    c.position.set([x, h + x * 0.28, z], 3 * i); // the disc leans a little
    c.normal[3 * i + 1] = 1; c.ao[i] = 0.25 + 0.75 * rnd() ** 2; c.path[i] = -1;
    c.kind[i] = KIND.floor; c.part[i] = space; c.boneA[i] = c.boneB[i] = BONES.still;
  }
  return c;
}

/** Fetches structures on demand; every one is loaded at most once. */
export function createLibrary(meta, total) {
  const cache = new Map();
  const space = meta.parts.length - 1;
  const regionOf = (part) => meta.parts[part]?.[2] ?? meta.regions.length - 1;
  const ready = (cloud) => ({ cloud, tex: toTextures(cloud, regionOf) });
  return {
    galaxy: () => ready(galaxy(total, space)),
    get(name, onBytes) {
      if (!cache.has(name)) {
        const names = [`${name}.base.bin`, ...(total > meta.base ? [`${name}.full.bin`] : [])];
        let done = 0;
        const p = Promise.all(names.map((n) => file(n).then((b) => { onBytes?.(++done / names.length); return b; }))).then((bufs) => {
          const cloud = emptyCloud(meta.base + (bufs[1] ? meta.total - meta.base : 0));
          for (const b of bufs) decodeInto(cloud, b);
          return { name, ...ready(cloud) };
        });
        p.catch(() => cache.delete(name)); // a lost connection may be back next time
        cache.set(name, p);
      }
      return cache.get(name);
    },
  };
}
