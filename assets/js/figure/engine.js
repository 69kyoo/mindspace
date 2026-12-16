// The figure: a body of stars. This file runs it — the frame loop, the structures it changes
// between, and what can be done to it (waves, signals, light, focus). It knows nothing of chat or
// login; the pages tell it what happened. Look: shaders.js · camera.js · post.js · picking.js
import * as THREE from 'three';
import { createBody } from '../lib/bodyPhysics.js';
import { BASE_POINTS, LEVELS, createGovernor, startLevel } from '../lib/quality.js';
import { HAZE_FRAG, LINE_FRAG, LINE_VERT, MARK_VERT, SIM_FRAG, SKY_VERT, STAR_FRAG, STAR_VERT } from './shaders.js';
import { createCamera, FOV } from './camera.js';
import { createLibrary, loadMeta, WIDTH } from './clouds.js';
import { createPost, fullScreen } from './post.js';
import { measure, pick, posed, project } from './picking.js';

const GLOW = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true };
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
// where the heart is in each structure, and its size
const HEART = { skeleton: [0.1739, 4.4456, 0.5717, 1], nerves: [0.1739, 4.4456, 0.5717, 1], heart: [0, 0, 0, 8.2], brain: [0, 0, 0, 1] };
// starlight: cool white bone, ice-blue nerves, an ember for a heart, and lobes a shade apart
const BONE_TINT = [0.80, 0.89, 1.0], NERVE_TINT = [0.42, 0.72, 1.0];
const TINT = {
  cord: NERVE_TINT, armNerves: NERVE_TINT, trunkNerves: NERVE_TINT, legNerves: NERVE_TINT,
  frontal: [0.78, 0.86, 1.0], parietal: [0.66, 0.86, 1.0], temporal: [0.86, 0.82, 1.0], occipital: [0.72, 0.78, 1.0],
  limbic: [1.0, 0.84, 0.74], cerebellum: [0.70, 0.93, 0.96], stem: [1.0, 0.92, 0.82],
  ventricles: [1.0, 0.52, 0.40], atria: [1.0, 0.60, 0.47], aorta: [1.0, 0.44, 0.36],
  pulmonary: [0.55, 0.66, 1.0], cava: [0.45, 0.58, 1.0], coronary: [1.0, 0.74, 0.50],
};
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ start?: string, onProgress?: (share: number) => void, moving?: boolean, intro?: number }} opts
 *   start: the structure to form first; moving: false keeps everything still (reduced motion)
 */
export async function createFigure(canvas, { start = 'skeleton', onProgress, moving = true, intro = 2.8 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  renderer.debug.checkShaderErrors = location.hostname === 'localhost'; // asking for errors makes the page wait
  const gl = renderer.getContext();
  const canSim = !!gl.getExtension('EXT_color_buffer_float');
  const level = startLevel({
    width: innerWidth, deviceMemory: navigator.deviceMemory, cores: navigator.hardwareConcurrency,
    saveData: navigator.connection?.saveData, coarse: matchMedia('(pointer: coarse)').matches,
  });
  const governor = createGovernor({ level });
  const total = LEVELS[level].points > BASE_POINTS ? LEVELS[0].points : BASE_POINTS;

  const meta = await loadMeta();
  const regionId = Object.fromEntries(meta.regions.map((r, i) => [r.key, i]));
  const R = meta.regions.length, library = createLibrary(meta, total), rows = Math.ceil(total / WIDTH);
  const body = createBody({ idle: moving });
  const camera = createCamera();

  // --- what the shaders share ---
  const U = (value) => ({ value });
  const tint = meta.regions.map((r) => new THREE.Vector4(...(TINT[r.key] ?? BONE_TINT), 0));
  const bones = Array.from({ length: 13 }, () => new THREE.Matrix4());
  const still = new Float32Array(16 * 13);
  bones.forEach((b, i) => b.toArray(still, i * 16));
  const shared = {
    uPosA: U(null), uPosB: U(null), uAttA: U(null), uAttB: U(null), uSkinA: U(null), uSkinB: U(null), uOff: U(null), uVel: U(null),
    uMorph: U(1), uMorphFrom: U(new THREE.Vector3()), uSwirl: U(0.9), uBone: U(bones), uHeartA: U(new THREE.Vector4()), uHeartB: U(new THREE.Vector4()),
    uBeatPhase: U(0), uBeatPower: U(moving ? 1 : 0), uTime: U(moving ? 0 : 40), uSim: U(0), uPixel: U(1), uSize: U(0.03), uMarks: U(1),
    uKey: U(new THREE.Vector3(-0.5, 0.62, 0.6).normalize()), uTint: U(tint), uLit: U(new Float32Array(R)),
    uDimAll: U(1), uFocusOn: U(0), uFocusDist: U(30), uBlur: U(0), uReach: U(4), uThink: U(0.35),
    uVolley: U(Array.from({ length: 3 }, () => new THREE.Vector4(-1, 1, 0, -1))), uRes: U(new THREE.Vector2(1, 1)),
  };
  const sim = {
    uDt: U(0), uReset: U(0), uRayO: U(new THREE.Vector3()), uRayD: U(new THREE.Vector3(0, 0, -1)), uTouch: U(0), uTouchR: U(1),
    uWaveO: U(Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -1))), uWaveP: U(Array.from({ length: 4 }, () => new THREE.Vector4(8, 1, 0, 0))),
  };
  const defines = { WIDTH, REGIONS: R };
  const material = (vertexShader, fragmentShader, own = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, defines, vertexShader, fragmentShader, uniforms: { ...shared, ...own }, ...GLOW });

  // --- things drawn ---
  const scene = new THREE.Scene();
  const bare = (Kind, mat) => { // geometry without positions: the shader looks them up
    const g = new THREE.BufferGeometry();
    g.setDrawRange(0, 0);
    const o = new Kind(g, mat);
    o.frustumCulled = false;
    scene.add(o);
    return o;
  };
  const attributes = (o, count, attrs) => {
    const g = new THREE.BufferGeometry();
    for (const [k, [data, size]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(data, size));
    g.setDrawRange(0, count);
    o.geometry.dispose(); o.geometry = g;
  };
  const haze = { uCentre: U(new THREE.Vector2(0.5, 0.5)), uHaze: U(1), uRadius: U(0.5), uHazeTint: U(new THREE.Vector3(0.75, 0.82, 1)) };
  const hazeMat = fullScreen(HAZE_FRAG, { uRes: shared.uRes, uTime: shared.uTime, ...haze });
  const sky = bare(THREE.Points, material(SKY_VERT, STAR_FRAG));
  {
    const n = level >= 3 ? 500 : 1100, p = new Float32Array(3 * n), r = new Float32Array(n), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { v.randomDirection().multiplyScalar(70); p.set([v.x, v.y, v.z], 3 * i); r[i] = Math.random(); }
    attributes(sky, n, { position: [p, 3], aRand: [r, 1] });
  }
  const stars = bare(THREE.Points, material(STAR_VERT, STAR_FRAG));
  const marks = bare(THREE.Points, material(MARK_VERT, STAR_FRAG));
  const lineU = { uLine: U(0) };
  const lines = bare(THREE.LineSegments, material(LINE_VERT, LINE_FRAG, lineU));
  marks.visible = lines.visible = false;

  // --- simulation ---
  const simTargets = canSim && moving ? [0, 1].map(() => new THREE.WebGLRenderTarget(WIDTH, rows, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false })) : null;
  const simMat = fullScreen(SIM_FRAG, { ...shared, ...sim }, { defines });
  const post = createPost(renderer, shared);
  let flip = 0, resetSim = true;
  function simulate(dt) {
    const from = simTargets[flip], to = simTargets[1 - flip];
    shared.uOff.value = from.textures[0]; shared.uVel.value = from.textures[1];
    sim.uDt.value = Math.min(dt, 1 / 40); sim.uReset.value = resetSim ? 1 : 0;
    resetSim = false;
    post.draw(simMat, to);
    flip = 1 - flip;
    shared.uOff.value = to.textures[0];
  }

  // --- structures ---
  let name = start, cloud = null, morph = null, queued = null, dirty = 2, dead = false;
  let current = library.galaxy(), currentName = null, fade = 0; // the picture comes up from dark
  const measured = new Map();
  function use(side, { tex }, heart = [0, 0, 0, 1]) {
    shared[`uPos${side}`].value = tex.pos; shared[`uAtt${side}`].value = tex.att; shared[`uSkin${side}`].value = tex.skin;
    shared[`uHeart${side}`].value.set(...heart);
  }
  use('A', current); use('B', current);

  // a change spreads from what the two structures have in common: the head, or the heart
  function origin(to) {
    if (currentName === 'brain' || currentName === 'heart') return [0, 0, 0];
    return to === 'brain' ? [0, 7.6, 0] : to === 'heart' ? [0.17, 4.4, 0.5] : [0, 2, 0];
  }
  function begin(next, nextName, { duration = 2.6, from = origin(nextName), swirl = 0.9, keepView = false, speed = 2.2 } = {}) {
    use('A', current, HEART[currentName]); use('B', next, HEART[nextName]);
    current = next; currentName = nextName; cloud = next.cloud;
    if (!keepView) camera.overview(nextName, { speed });
    if (!moving) { shared.uMorph.value = 1; camera.jump(); fade = 0; dirty = 2; return Promise.resolve(); }
    shared.uMorph.value = 0; shared.uMorphFrom.value.set(...from); shared.uSwirl.value = swirl;
    return new Promise((done) => { morph = { t: 0, duration, done }; });
  }
  /** Turn into another structure. Resolves when it has formed (or at once if overtaken). */
  async function show(nextName, opts) {
    if (nextName === name) return;
    name = nextName;
    focus(null);
    const next = await library.get(nextName);
    if (name !== nextName || dead || nextName === currentName) return; // something else was asked for meanwhile
    if (morph) { queued = [next, nextName, opts]; morph.hurry = true; return; }
    await begin(next, nextName, opts);
  }

  // --- light and signals ---
  const lights = new Float32Array(R), lit = new Float32Array(R);
  let focusGoal = 0, dim = 1, dimGoal = 1, bpm = 54, think = 0.35, thinkGoal = 0.35, waveAt = 0, volleyAt = 0, shake = 0, excite = 0, lineGoal = 0;
  /** light up regions; it fades by itself */
  function flash(keys, amount = 1) {
    if (!moving) return;
    for (const k of [].concat(keys)) if (k in regionId) lights[regionId[k]] = Math.min(2.2, lights[regionId[k]] + amount);
  }
  /** keep these regions bright and the rest dim; null ends it */
  function focus(keys) {
    const list = keys && [].concat(keys);
    if (list) for (let i = 0; i < R; i++) lit[i] = list.includes(meta.regions[i].key) ? 1 : 0;
    focusGoal = list ? 1 : 0;
    dirty = 2;
  }
  /** a ring of force and warmth spreading from a point */
  function wave(at, { speed = 9, width = 1, push = 26, warmth = 1 } = {}) {
    sim.uWaveO.value[waveAt].set(...at, 0); sim.uWaveP.value[waveAt].set(speed, width, push, warmth);
    waveAt = (waveAt + 1) % 4;
  }
  /** a burst of signals down the nerves (dir 1: from the brain, -1: to it) */
  function volley({ dir = 1, strength = 1, region: key = null } = {}) {
    shared.uVolley.value[volleyAt].set(0, dir, strength, key ? regionId[key] : -1);
    volleyAt = (volleyAt + 1) % 3;
  }

  // --- stars that stand for something ---
  /** @param {{ slot: number, color?: number[], born?: number, lit?: number, chosen?: boolean }[]} list born: seconds since it appeared */
  function setMarks(list) {
    const n = list.length, slot = new Float32Array(n), color = new Float32Array(3 * n), mark = new Float32Array(3 * n), now = shared.uTime.value;
    list.forEach((m, i) => {
      slot[i] = m.slot; color.set(m.color ?? [0.8, 0.9, 1], 3 * i);
      mark.set([m.born == null || !moving ? -1e4 : now - m.born, m.lit ?? 1, m.chosen ? 1 : 0], 3 * i);
    });
    attributes(marks, n, { aSlot: [slot, 1], aColor: [color, 3], aMark: [mark, 3] });
    marks.visible = n > 0; dirty = 2;
  }
  /** a constellation: these stars joined in order; null ends it */
  function setLine(slots) {
    lineGoal = slots?.length > 1 ? 1 : 0; dirty = 2;
    if (!lineGoal) return;
    const n = (slots.length - 1) * 2, s = new Float32Array(n), e = new Float32Array(n);
    for (let i = 0; i < n; i++) { s[i] = slots[(i >> 1) + (i & 1)]; e[i] = i & 1; }
    attributes(lines, n, { aSlot: [s, 1], aEnd: [e, 1] });
    lines.visible = true;
  }

  // --- size and quality ---
  let W = 1, H = 1, starSize = 0.031;
  function resize() {
    W = Math.max(1, canvas.clientWidth); H = Math.max(1, canvas.clientHeight);
    const q = LEVELS[governor.level], ratio = Math.min(devicePixelRatio, q.pixelRatio);
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
    const w = Math.floor(W * ratio), h = Math.floor(H * ratio), count = Math.min(q.points, total);
    shared.uRes.value.set(w, h); shared.uPixel.value = h / (2 * TAN);
    post.resize(w, h); post.mix.uniforms.uBloom.value = q.bloom;
    stars.geometry.setDrawRange(0, count);
    starSize = 0.031 * (96000 / count) ** 0.45; // fewer stars, each a little larger
    shared.uSim.value = simTargets && governor.level < 4 ? 1 : 0;
    camera.resize(W, H); dirty = 2;
  }
  const watch = new ResizeObserver(resize);

  // --- the pointer ---
  const pointer = { x: 0, y: 0, on: false, speed: 0, seen: 0 }, caster = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3();
  function movePointer(x, y, on = true) {
    if (on && pointer.on) pointer.speed = Math.min(1, pointer.speed + Math.hypot(x - pointer.x, y - pointer.y) / 160);
    if (on) { pointer.x = x; pointer.y = y; pointer.seen = performance.now(); }
    pointer.on = on;
  }
  const rayAt = (x, y) => { ndc.set((x / W) * 2 - 1, 1 - (y / H) * 2); caster.setFromCamera(ndc, camera.cam); return caster.ray; };
  /** the point under the pointer, as deep as the camera looks */
  function pointAt(x, y) {
    const r = rayAt(x, y), f = camera.cam.getWorldDirection(v3), t = camera.cur.dist / Math.max(0.2, r.direction.dot(f));
    return [r.origin.x + r.direction.x * t, r.origin.y + r.direction.y * t, r.origin.z + r.direction.z * t];
  }
  const VP = new THREE.Matrix4();
  const viewProj = () => VP.multiplyMatrices(camera.cam.projectionMatrix, camera.cam.matrixWorldInverse).elements;
  const pose = () => (moving ? body.matrices : still);
  /** what star is at a place on the canvas (px)? */
  function starAt(x, y, { radius = 16, quick = false, within = null } = {}) {
    if (!cloud || morph) return null;
    const count = quick ? Math.min(24000, total) : stars.geometry.drawRange.count;
    const ids = within && new Set(within.map((k) => regionId[k])), accept = ids && ((j) => ids.has(meta.parts[cloud.part[j]][2]));
    const i = pick(cloud, pose(), viewProj(), W, H, x, y, { count, radius, accept });
    return i < 0 ? null : starInfo(i);
  }
  function starInfo(i) {
    const part = meta.parts[cloud.part[i]], pos = posed(cloud, pose(), i), { key, hu } = meta.regions[part[2]];
    const side = pos[0] > 0.12 ? 'Bal' : pos[0] < -0.12 ? 'Jobb' : null; // the figure's own left is +x
    return { slot: i, name: part[0], latin: part[1], region: key, regionName: hu, pos, normal: [...cloud.normal.slice(3 * i, 3 * i + 3)], side, path: cloud.path[i], kind: cloud.kind[i] };
  }
  function region(key) {
    const id = `${currentName}/${key}`;
    if (!measured.has(id)) measured.set(id, measure(cloud, (part) => meta.parts[part]?.[2] === regionId[key]));
    return measured.get(id);
  }

  /** the stars closest to one, nearest first */
  function neighbours(slot, n = 6) {
    const c = cloud.position, o = 3 * slot, best = [];
    for (let i = 0; i < Math.min(BASE_POINTS, cloud.count); i++) {
      if (i === slot || cloud.kind[i] !== cloud.kind[slot]) continue;
      const d = (c[3 * i] - c[o]) ** 2 + (c[3 * i + 1] - c[o + 1]) ** 2 + (c[3 * i + 2] - c[o + 2]) ** 2;
      if (best.length < n || d < best.at(-1).d) { best.push({ i, d }); best.sort((x, y) => x.d - y.d); if (best.length > n) best.pop(); }
    }
    return best.map((b) => b.i);
  }

  // --- the loop ---
  const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let query = null, asked = false, gpuMs = 0, cpuMs = 0, last = 0, raf = 0, exploring = false, lost = false, turnedAt = 0;
  const onFrame = new Set();

  function advanceMorph(dt) {
    morph.t += (dt / morph.duration) * (morph.hurry ? 2.5 : 1);
    shared.uMorph.value = Math.min(1, morph.t);
    if (morph.t < 1) return;
    const { done } = morph;
    morph = null; done();
    if (!queued) return;
    const [next, nextName, opts] = queued;
    queued = null;
    if (nextName !== currentName) begin(next, nextName, opts);
  }
  function advanceLight(dt, k) {
    dim += (dimGoal - dim) * k(3); shared.uDimAll.value = dim;
    shared.uFocusOn.value += (focusGoal - shared.uFocusOn.value) * k(4);
    const l = shared.uLit.value;
    for (let i = 0; i < R; i++) { l[i] += (lit[i] - l[i]) * k(6); lights[i] *= Math.exp(-dt * 1.3); tint[i].w = lights[i]; }
    lineU.uLine.value += (lineGoal - lineU.uLine.value) * k(5);
    if (!lineGoal && lineU.uLine.value < 0.01) lines.visible = false;
    excite *= Math.exp(-dt * 0.45); think += (thinkGoal - think) * k(1.2);
    shared.uThink.value = think + excite * 0.6;
    shared.uBeatPhase.value += (dt * (bpm + excite * 34)) / 60;
    for (const w of sim.uWaveO.value) if (w.w >= 0 && (w.w += dt) > 4) w.w = -1;
    for (const w of shared.uVolley.value) if (w.x >= 0 && (w.x += dt) > 2.6) w.x = -1;
  }
  function advanceView(dt, now) {
    const there = pointer.on && now - pointer.seen < 12000;
    const look = there ? [(pointer.x / W - 0.5 + camera.cur.offX / W) * 2, (0.5 - pointer.y / H - camera.cur.offY / H) * 2] : [0, 0];
    if (!exploring && turnedAt && now - turnedAt > 2500) { turnedAt = 0; camera.overview(currentName, { speed: 1.4 }); }
    camera.step(dt, { idle: moving ? (exploring ? 0.12 : 1) : 0, lean: look, shake, time: shared.uTime.value });
    shake *= Math.exp(-dt * 5);
    if (moving) { // it looks at the pointer only while it faces us
      const follow = (exploring ? 0.35 : 1) * Math.max(0, Math.cos(camera.cur.yaw));
      body.step(dt, { look: [look[0] * follow, look[1] * follow] });
      bones.forEach((b, i) => b.fromArray(body.matrices, i * 16));
    }
    const d = camera.cur.dist, close = 1 - THREE.MathUtils.smoothstep(d, 4, 18);
    shared.uFocusDist.value = d; shared.uReach.value = Math.max(0.5, Math.min(camera.deep, d * 0.25)); shared.uBlur.value = close * 0.7; shared.uSize.value = starSize * (1 - 0.5 * close); // close up: smaller, sharper stars, or they melt together
    haze.uCentre.value.set(0.5 - camera.cur.offX / W, 0.5 + camera.cur.offY / H);
    haze.uRadius.value = 0.62 * Math.min(1.6, camera.fit / d); haze.uHaze.value = dim * (1 + excite * 0.7);
    const r = rayAt(pointer.x, pointer.y);
    sim.uRayO.value.copy(r.origin); sim.uRayD.value.copy(r.direction); sim.uTouchR.value = (140 * TAN * d) / H; // 70 px
    pointer.speed *= Math.exp(-dt * 2.2);
    sim.uTouch.value += ((there && !morph ? 0.22 + 0.78 * pointer.speed : 0) - sim.uTouch.value) * (1 - Math.exp(-dt * 8));
  }
  function draw(dt) {
    const timing = clock && !asked && (query ??= gl.createQuery());
    if (timing) gl.beginQuery(clock.TIME_ELAPSED_EXT, query);
    if (shared.uSim.value) simulate(dt);
    renderer.setRenderTarget(post.main); renderer.clear();
    post.draw(hazeMat, post.main);
    renderer.render(scene, camera.cam);
    post.finish();
    if (timing) { gl.endQuery(clock.TIME_ELAPSED_EXT); asked = true; }
    else if (asked && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
      asked = false;
      if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) gpuMs = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const late = now - last, dt = Math.min(late / 1000, 0.1);
    last = now;
    if (lost || dt <= 0) return;
    if (!moving && dirty <= 0 && fade >= 1) return; // a still picture is drawn only when something changed
    dirty--;
    const t0 = performance.now();
    if (moving) shared.uTime.value += dt;
    if (cloud) fade = Math.min(1, fade + dt / (moving ? 1.1 : 0.4));
    post.mix.uniforms.uFade.value = smooth(fade);
    if (morph) advanceMorph(dt);
    advanceLight(dt, (rate) => (moving ? 1 - Math.exp(-dt * rate) : 1));
    if (!moving) camera.jump();
    advanceView(dt, now);
    draw(dt);
    for (const fn of onFrame) fn(dt);
    cpuMs += (performance.now() - t0 - cpuMs) * 0.1;
    // with a GPU clock the cost is known; without one, only that frames come late
    if (fade >= 1 && governor.frame(clock ? gpuMs : late > 21 ? late : 8) !== null) resize();
  }
  const onVisible = () => { cancelAnimationFrame(raf); if (!document.hidden && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const onLost = (e) => { e.preventDefault(); lost = true; };
  const onBack = () => { lost = false; resetSim = true; query = null; asked = false; dirty = 2; };

  resize(); watch.observe(canvas);
  const first = await library.get(start, onProgress);
  document.addEventListener('visibilitychange', onVisible);
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onBack);
  camera.overview(start); camera.jump();
  if (moving) { camera.cur.dist *= 1.5; camera.cur.yaw -= 1.1; camera.cur.pitch += 0.25; } // glide in
  const formed = begin(first, start, { duration: intro, from: [0, 0, 0], swirl: 0.55, speed: 1.5 });
  onVisible();

  return {
    formed, meta, camera, moving, onFrame, show, focus, flash, wave, volley, setMarks, setLine, starAt, starInfo, region, neighbours, movePointer, pointAt,
    preload: (n) => library.get(n),
    get structure() { return currentName; }, get wanted() { return name; }, get cloud() { return cloud; }, get busy() { return !!morph; }, get exploring() { return exploring; },
    get stats() { return { level: LEVELS[governor.level].name, points: stars.geometry.drawRange.count, gpuMs, cpuMs }; },
    setBeat(v) { bpm = v; }, setThink(v) { thinkGoal = v; }, excite(v) { if (moving) excite = Math.min(1.5, excite + v); },
    setDim(v) { dimGoal = v; dirty = 3; },
    /** px the interface covers on each side: the figure stands in the middle of the rest */
    setFree(f, o) { camera.setFree(f, o); dirty = 3; },
    /** a jolt where it was touched */
    strike(at, power = 1) {
      if (!moving) return;
      body.kick(0.5 * power); shake = 0.25 * power;
      wave(at, { push: 40 * power, width: 0.7, warmth: 1.3, speed: 10 }); volley({ strength: power });
    },
    rotate(dx, dy) { camera.rotate(dx, dy); turnedAt = performance.now(); dirty = 3; },
    redraw() { dirty = 3; },
    explore(on) {
      exploring = on; turnedAt = 0; shared.uMarks.value = on ? 2 : 1;
      if (!on) { focus(null); setLine(null); camera.overview(currentName); }
      dirty = 3;
    },
    /** where a star, or a point of the body's space, is on the canvas now (px) */
    onScreen(at) { const q = project(viewProj(), typeof at === 'number' ? posed(cloud, pose(), at) : at, W, H); return { x: q[0], y: q[1], visible: q[2] > 0 }; },
    dispose() { dead = true; cancelAnimationFrame(raf); watch.disconnect(); document.removeEventListener('visibilitychange', onVisible); post.dispose(); renderer.dispose(); },
  };
}
