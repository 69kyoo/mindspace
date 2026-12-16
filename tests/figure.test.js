import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeInto, emptyCloud, encodeFormation, KIND, STRIDE } from '../assets/js/lib/formationCodec.js';
import { placeMessages, starPlaces } from '../assets/js/lib/messageStars.js';
import { REGIONS, SHORT, STRUCTURES, fullName, regionOf } from '../assets/js/lib/anatomy.js';
import { createBody, JOINTS } from '../assets/js/lib/bodyPhysics.js';
import { BASE_POINTS, LEVELS } from '../assets/js/lib/quality.js';
import { BONE_COUNT } from '../assets/js/lib/rig.js';
import { measure, pick, posed, project } from '../assets/js/figure/picking.js';

const dir = new URL('../assets/figure/', import.meta.url);
const meta = JSON.parse(fs.readFileSync(new URL('figure.json', dir), 'utf8'));
const load = (name) => {
  const cloud = emptyCloud(meta.total);
  for (const part of ['base', 'full']) {
    const raw = gunzipSync(fs.readFileSync(new URL(`${name}.${part}.bin`, dir)));
    decodeInto(cloud, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  }
  return cloud;
};
const clouds = Object.fromEntries(STRUCTURES.map((s) => [s.id, load(s.id)]));
const keyOf = (part) => meta.regions[meta.parts[part][2]].key;

test('a particle survives the file format', () => {
  const pts = [
    { p: [1.25, -8.5, 0.333], n: [0, 0.6, -0.8], ao: 0.5, kind: KIND.bone, part: 41, path: 12.34, skin: [4, 5, 0.25] },
    { p: [-16, 0, 16], n: [1, 0, 0], ao: 1, kind: KIND.vein, part: 0, path: -1, skin: [12, 12, 0] },
  ];
  const bytes = encodeFormation(pts);
  assert.equal(bytes.byteLength, 2 * STRIDE);
  const c = decodeInto(emptyCloud(2), bytes.buffer);
  pts.forEach((q, i) => {
    for (let a = 0; a < 3; a++) {
      assert.ok(Math.abs(c.position[3 * i + a] - q.p[a]) < 1e-3);
      assert.ok(Math.abs(c.normal[3 * i + a] - q.n[a]) < 0.03);
    }
    assert.ok(Math.abs(c.ao[i] - q.ao) < 0.01 && Math.abs(c.path[i] - q.path) < 0.01);
    assert.deepEqual([c.kind[i], c.part[i], c.boneA[i], c.boneB[i]], [q.kind, q.part, q.skin[0], q.skin[1]]);
  });
  assert.throws(() => decodeInto(emptyCloud(1), bytes.buffer), /bad formation/);
});

test('every structure has all its stars, with bones, parts and kinds that exist', () => {
  assert.equal(meta.base, BASE_POINTS);
  assert.equal(meta.total, LEVELS[0].points);
  for (const [name, c] of Object.entries(clouds)) {
    assert.equal(c.count, meta.total, name);
    for (let i = 0; i < c.count; i++) {
      if (c.boneA[i] >= BONE_COUNT || c.boneB[i] >= BONE_COUNT || c.part[i] >= meta.parts.length || c.kind[i] > KIND.ghost) assert.fail(`${name} ${i}`);
    }
  }
});

test('the joints the body bends at are the ones measured on the atlas', () => {
  for (const [k, v] of Object.entries(JOINTS)) v.forEach((x, a) => assert.ok(Math.abs(x - meta.joints[k][a]) < 1e-3, `${k} ${a}`));
});

test('every region offered in explore mode really has stars in that structure', () => {
  for (const { id } of STRUCTURES) {
    const seen = new Set();
    for (let i = 0; i < BASE_POINTS; i++) seen.add(keyOf(clouds[id].part[i])); // also on a phone
    for (const r of REGIONS[id]) {
      for (const k of r.keys) assert.ok(seen.has(k), `${id}/${r.id}: ${k}`);
      if (r.story) assert.ok(SHORT[r.story], r.story);
    }
  }
  assert.equal(regionOf('skeleton', 'frontal').id, 'brain');
  assert.equal(regionOf('brain', 'feet'), null);
});

test('paired bones have a side, single ones do not', () => {
  assert.equal(fullName({ name: 'Combcsont', latin: 'Femur', region: 'legs', side: 'Bal' }), 'Bal combcsont');
  assert.equal(fullName({ name: 'Homlokcsont', latin: 'Os frontale', region: 'skull', side: 'Bal' }), 'Homlokcsont');
  assert.equal(fullName({ name: 'Bal pitvar', latin: 'Atrium sinistrum', region: 'atria', side: 'Bal' }), 'Bal pitvar');
});

test('a message always gets the same star, and no two share one', () => {
  const places = starPlaces(clouds.skeleton);
  assert.ok(places.length > 3000);
  for (const i of places) assert.ok(i < BASE_POINTS && clouds.skeleton.kind[i] === KIND.bone);
  const ids = Array.from({ length: 900 }, (_, i) => i + 1), a = placeMessages(ids, places);
  assert.equal(new Set(a.values()).size, 900);
  assert.deepEqual([...placeMessages([...ids].reverse(), places)], [...a]);
  assert.equal(placeMessages([1, 2, 3], [7]).size, 1);
  assert.equal(placeMessages([1], []).size, 0);
});

test('pointing at a star finds it; an empty place finds nothing', () => {
  const c = clouds.skeleton, bones = createBody({ idle: false }).matrices;
  // a camera 30 units in front, looking at the origin: column-major projection · view
  const f = 1 / Math.tan((34 * Math.PI) / 360), vp = [f, 0, 0, 0, 0, f, 0, 0, 0, 0, -1, -1, 0, 0, 29.9, 30];
  for (const i of starPlaces(c).filter((_, k) => k % 700 === 0)) {
    const [x, y] = project(vp, posed(c, bones, i), 1000, 1000);
    const hit = pick(c, bones, vp, 1000, 1000, x, y, { count: c.count, radius: 4 });
    const [hx, hy] = project(vp, posed(c, bones, hit), 1000, 1000);
    assert.ok(hit >= 0 && Math.hypot(hx - x, hy - y) <= 4);
  }
  assert.equal(pick(c, bones, vp, 1000, 1000, 5, 5, { count: c.count, radius: 10 }), -1);
  const skull = measure(c, (p) => keyOf(p) === 'skull'), feet = measure(c, (p) => keyOf(p) === 'feet');
  assert.ok(skull.centre[1] > 6 && feet.centre[1] < -7 && skull.radius < 2);
  assert.equal(measure(c, () => false), null);
});
