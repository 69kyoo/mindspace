// The living figure behind both pages: a WebGL point cloud. On the login page it is a brain that
// assembles and breathes; on success it unfolds into a skeleton, which stands behind the chat,
// alive: it breathes, sways, follows the pointer with its head, swings its arms, and shudders
// when clicked.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { generateBrain } from './lib/brainShape.js';
import { generateSkeleton, brainInSkull, SKELETON, PARTS } from './lib/skeleton.js';
import { pointBudget } from './lib/pointBudget.js';
import { BONES, BONE_COUNT, skinWeights } from './lib/rig.js';
import { createBody } from './lib/bodyPhysics.js';

const ASSEMBLE_SECONDS = 3.2;
const BASE_YAW = -Math.PI / 2 + 0.12; // side profile, like the reference
const CAMERA_Z = 5.4;

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uAssemble;
  uniform float uWindow;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec3 uMouse;
  uniform float uMouseStrength;
  uniform float uRipple;
  uniform float uScan;
  uniform vec3 uLight;
  uniform float uMorph;      // 0: the login brain, 1: the skeleton
  uniform float uMorphArc;   // how far points fly out on their way
  uniform float uBrainAlpha;
  uniform mat4 uBone[13];
  uniform vec4 uShock;       // xyz: where the last click landed, w: seconds since
  uniform float uFlash;      // seconds since a volley left the brain
  attribute vec3 aScatter;
  attribute vec3 aNormal;
  attribute vec3 aBrain;      // where the point sits in the login brain
  attribute vec3 aBrainColor;
  attribute vec3 aBone;       // bone a, bone b, weight of b
  attribute float aRand;
  attribute float aScale;
  attribute float aDelay;
  attribute float aMorphDelay;
  attribute float aKind; // 0 brain, 1 bone, 2 nerve, 3 dust, 4 floor
  attribute float aPath; // nerves: cm from the brain
  varying vec3 vColor;
  varying float vAlpha;

  float easeOutCubic(float t) { return 1.0 - pow(1.0 - t, 3.0); }
  float easeInOut(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0; }

  void main() {
    // the living body: every point rides one or two bones
    mat4 skin = uBone[int(aBone.x + 0.5)] * (1.0 - aBone.z) + uBone[int(aBone.y + 0.5)] * aBone.z;
    vec3 body = (skin * vec4(position, 1.0)).xyz;
    vec3 normal = normalize(mat3(skin) * aNormal + 1e-5);
    if (aKind > 2.5 && aKind < 3.5) {
      // dust: drifts slowly upward and sways, wrapping around
      body.y = position.y + mod(uTime * (0.12 + aRand * 0.2) + aRand * 40.0, 34.0) - 17.0;
      body.x += sin(uTime * 0.3 + aRand * 20.0) * 0.4;
      body.z += cos(uTime * 0.25 + aRand * 17.0) * 0.4;
    }

    // brain → skeleton: head first, then down the body; each point flies out in an arc
    float m = easeInOut(clamp((uMorph - aMorphDelay) / 0.5, 0.0, 1.0));
    vec3 home = mix(aBrain, body, m);
    vec3 fling = vec3(aRand - 0.5, 0.25 + fract(aRand * 7.31) * 0.6, fract(aRand * 3.71) - 0.5);
    home += fling * sin(m * 3.14159) * uMorphArc * (0.6 + aRand);

    float p = easeOutCubic(clamp((uAssemble - aDelay) / uWindow, 0.0, 1.0));
    vec3 pos = mix(aScatter, home, p);
    if (aKind < 0.5) pos += normalize(position + 1e-4) * sin(uTime * 1.3 + aRand * 40.0) * 0.008 * p;

    // pointer ripple: push nearby points outward, with a travelling ring
    float d = distance(pos, uMouse);
    float push = (1.0 - smoothstep(0.0, uRipple, d)) * uMouseStrength;
    float ring = sin(d * 26.0 / uRipple * 0.42 - uTime * 7.0) * 0.5 + 0.5;
    pos += normalize(pos - uMouse + 1e-4) * push * (0.12 + 0.08 * ring) * uRipple / 0.42;

    // a click: a shockwave races out from where it landed
    float ds = distance(pos, uShock.xyz);
    float wave = exp(-pow((ds - uShock.w * 6.0) / 0.7, 2.0)) * exp(-uShock.w * 1.4);
    pos += normalize(pos - uShock.xyz + 1e-4) * wave * 0.32;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + aRand * 2.5) + aRand * 90.0);
    float size = uSize * mix(1.0, aScale, m) * uPixelRatio * (0.6 + aRand * 0.8) * (1.0 + push * 1.5 + wave * 1.2) / -mv.z;

    // the nervous system fires from the brain outward: a pulse every 2 s, travelling 65 cm/s,
    // and a click sends a brighter volley down every nerve at once
    float ph = mod(uTime * 65.0 - aPath, 130.0);
    float pulse = aPath < 0.0 ? 0.0 : exp(-ph * 0.075) * smoothstep(0.0, 1.5, ph);
    pulse += aPath < 0.0 ? 0.0 : exp(-pow((aPath - uFlash * 160.0) / 7.0, 2.0)) * 0.7 * exp(-uFlash * 0.9);
    float source = exp(-mod(uTime * 65.0, 130.0) * 0.03) + 0.7 * exp(-uFlash * 3.0); // the brain flares

    // the figure's own light
    vec3 c;
    float a;
    if (aKind < 0.5) {
      float l = dot(color, vec3(0.3, 0.5, 0.2));
      float spark = pow(max(0.0, sin(uTime * 0.8 + aRand * 311.0)), 80.0) * 3.0;
      c = mix(vec3(l), vec3(0.8, 0.9, 1.0), 0.6) * (0.4 + 0.45 * source + spark) * (1.0 + push * 1.2);
      a = twinkle * mix(0.3, 1.0, p);
    } else if (aKind < 1.5) {
      // bone: lit like an x-ray: soft key light plus a bright rim along every silhouette
      vec3 n = normalize(normalMatrix * normal);
      vec3 v = normalize(-mv.xyz);
      float rim = pow(1.0 - abs(dot(n, v)), 2.4);
      float key = max(dot(n, uLight), 0.0);
      float scan = exp(-pow((position.y - uScan) / 0.45, 2.0));
      float lum = color.r * (0.1 + 0.4 * key + 1.35 * rim + 0.8 * scan);
      c = vec3(0.82, 0.88, 0.97) * lum * (1.0 + push);
      a = p * (0.88 + 0.12 * twinkle);
    } else if (aKind < 2.5) {
      c = vec3(0.72, 0.86, 1.0) * color.r * (0.1 + 5.0 * pulse);
      size *= 1.0 + 2.6 * min(pulse, 1.0);
      a = p;
    } else if (aKind < 3.5) {
      c = vec3(0.75, 0.82, 0.95) * color.r * (0.5 + 0.5 * sin(uTime * 0.7 + aRand * 50.0));
      a = p * 0.6;
    } else {
      // floor: a pool of light under the feet, shimmering faintly
      c = vec3(0.7, 0.8, 0.95) * color.r * (0.8 + 0.2 * sin(uTime * 1.1 + aRand * 60.0) + 0.6 * source);
      a = p;
    }
    c *= 1.0 + wave * 2.5;
    // the login brain's own colours, until the point leaves for its bone
    vec3 cb = aBrainColor * (1.0 + push * 1.2);
    float ab = twinkle * mix(0.3, 1.0, p) * uBrainAlpha;
    vColor = mix(cb, c, m);
    vAlpha = mix(ab, a, m);
    gl_PointSize = size;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor * a * a * vAlpha, 1.0);
  }
`;

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch {
    return false;
  }
}

const HANDOFF = 'mindspace:figure';
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a, b, t) => a + (b - a) * t;
// a skeleton that was formed on the login page a moment ago: the chat starts with it standing
function takeHandoff() {
  try {
    const raw = sessionStorage.getItem(HANDOFF);
    sessionStorage.removeItem(HANDOFF);
    const h = raw && JSON.parse(raw);
    return h && Date.now() - h.at < 15000 ? h : null;
  } catch { return null; }
}

/**
 * The brain-and-skeleton background. One figure, two framings:
 *   layout 'panel' (login): the big brain beside #auth-panel; morphToFigure() turns it into the
 *     skeleton and moves the camera to the chat's framing, so the chat page starts where it ends.
 *   layout 'right' (forum): the skeleton in the right ~40% of the screen (centred on phones).
 * @param {HTMLCanvasElement} canvas
 * @param {{ onProgress?: (p: number) => void, budget?: number, layout?: 'panel' | 'right' }} [opts]
 * @returns {{ morphToFigure(): Promise<void>, dispose(): void, counts: number[], pointCount: number } | null}
 */
export function startBrain(canvas, opts = {}) {
  if (!webglAvailable()) return null;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const login = opts.layout !== 'right';
  // both pages build the very same figure, so the login page can hand it over
  const count = opts.budget ?? Math.round(pointBudget({ width: innerWidth, deviceMemory: navigator.deviceMemory, reducedMotion }) * 1.5);
  const handoff = login ? null : takeHandoff();

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const pixelRatio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 100);
  camera.position.set(0, 0.1, CAMERA_Z);

  const fig = buildFigure(count, login);
  const geometry = new THREE.BufferGeometry();
  const attr = (name, data, size) => geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
  for (const [name, size] of [['position', 3], ['color', 3], ['aScatter', 3], ['aNormal', 3], ['aBrain', 3], ['aBrainColor', 3],
    ['aBone', 3], ['aRand', 1], ['aScale', 1], ['aDelay', 1], ['aMorphDelay', 1], ['aKind', 1], ['aPath', 1]]) attr(name, fig[name], size);

  const body = createBody();
  const boneMats = Array.from({ length: BONE_COUNT }, () => new THREE.Matrix4());
  const uniforms = {
    uTime: { value: handoff?.time ?? 0 },
    uAssemble: { value: reducedMotion || handoff ? 1 : 0 },
    uWindow: { value: login ? 0.6 : 0.45 },
    uRipple: { value: login ? 0.42 : 1.4 },
    uScan: { value: 99 },
    uLight: { value: new THREE.Vector3(-0.45, 0.75, 0.5).normalize() },
    uSize: { value: 0 },
    uPixelRatio: { value: pixelRatio },
    uMouse: { value: new THREE.Vector3(99, 99, 99) },
    uMouseStrength: { value: 0 },
    uMorph: { value: login ? 0 : 1.2 },
    uMorphArc: { value: 0 },
    uBrainAlpha: { value: 0.72 }, // the login brain has 1.5× the points it used to: keep its glow
    uBone: { value: boneMats },
    uShock: { value: new THREE.Vector4(99, 99, 99, 99) },
    uFlash: { value: handoff ? 0 : 99 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // the bones move the points beyond the static bounds
  // the rig turns the whole figure about its own centre; the brain stays at the points' origin
  const rig = new THREE.Group();
  rig.add(points);
  scene.add(rig);
  const top = SKELETON.top, bottom = SKELETON.bottom - 0.4;
  const halfH = (top - bottom) / 2, halfW = SKELETON.halfWidth;

  // faint synapses: the login brain's, and the skull brain's (which rides the head)
  const brainSynapses = buildSynapses(fig.aBrain, fig.brainCount, Math.round(fig.brainCount / 90));
  const skullSynapses = buildSynapses(fig.position, fig.brainCount, Math.round(fig.brainCount / 90));
  skullSynapses.matrixAutoUpdate = false;
  points.add(brainSynapses, skullSynapses);

  const useBloom = count > 9000;
  let composer = null;
  let bloom = null;
  if (useBloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.95, 0.55, 0.1);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // --- framing: where the camera stands for the brain beside the panel, and for the skeleton
  const tan = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let brainFrame = null, figFrame = null;
  function frames() {
    const w = innerWidth, h = innerHeight, aspect = w / h;
    const desktopR = w >= 900, free = desktopR ? 0.4 : 1;
    const zR = Math.max(CAMERA_Z, halfW / (tan() * aspect * free * 0.8), halfH / (tan() * 0.84));
    figFrame = {
      offX: desktopR ? -(w * (1 - free)) / 2 : 0, offY: 0, z: zR, y: -(top + bottom) / 2,
      size: 11 * Math.max(1, zR / 8.5), yaw: -0.42, tilt: -0.03, swing: 0.3, follow: 0.15, lift: 0.03, sphere: halfH,
    };
    const panel = document.getElementById('auth-panel');
    const rect = panel?.getBoundingClientRect() ?? { width: 0, height: 0 };
    const desktop = w >= 768;
    const fracW = desktop ? (w - rect.width) / w : 1;
    const fracH = desktop ? 1 : Math.max(0.25, (h - rect.height) / h);
    brainFrame = {
      offX: desktop ? -rect.width / 2 : 0, offY: desktop ? 0 : rect.height / 2,
      z: Math.max(CAMERA_Z, 1.5 / (tan() * aspect * fracW * 0.82), 1.2 / (tan() * fracH * 0.82)), y: 0,
      size: 10, yaw: BASE_YAW, tilt: 0.08, swing: 0.35, follow: 0.25, lift: 0.1, sphere: 1.25,
    };
  }
  let view = null; // the framing in use, blended by the morph
  const sphere = new THREE.Sphere(new THREE.Vector3(), 4);
  function applyFrame(k) {
    const a = brainFrame, b = figFrame, e = easeInOut(Math.min(1, Math.max(0, k)));
    view = {};
    for (const key of Object.keys(b)) view[key] = lerp(a[key], b[key], e);
    camera.setViewOffset(innerWidth, innerHeight, view.offX, view.offY, innerWidth, innerHeight);
    camera.updateProjectionMatrix();
    points.position.y = view.y;
    uniforms.uSize.value = view.size;
    uniforms.uRipple.value = lerp(0.42, 1.4, e);
    sphere.radius = view.sphere;
  }
  let camShake = 0;
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    frames();
    applyFrame(login ? morphK : 1);
    if (reducedMotion) render();
  }
  let morphK = 0; // the camera's progress from the brain's framing to the skeleton's
  addEventListener('resize', resize);
  resize();

  // pointer → point in the figure's local space; how close it is to the head
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const facing = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const headWorld = new THREE.Vector3();
  let pointerActive = false;
  let tiltX = 0, tiltY = 0, near = 0;
  function onPointer(e) {
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    tiltX = ndc.x; tiltY = ndc.y;
    raycaster.setFromCamera(ndc, camera);
    // over the figure? (a sphere round the rig's centre), and where on its plane
    pointerActive = !!raycaster.ray.intersectSphere(sphere, hit) && !!raycaster.ray.intersectPlane(facing, hit);
    if (pointerActive) uniforms.uMouse.value.copy(points.worldToLocal(hit.clone()));
    // nearness to the head, on screen
    headWorld.set(0, 0, 0); points.localToWorld(headWorld); headWorld.project(camera);
    near = 1 - Math.min(1, Math.max(0, (Math.hypot(headWorld.x - ndc.x, (headWorld.y - ndc.y) / camera.aspect) - 0.04) / 0.25));
  }
  addEventListener('pointermove', onPointer);
  addEventListener('pointerleave', () => { pointerActive = false; near = 0; });

  // a click on the figure (not on the interface over it) jolts it
  let bloomKick = 0;
  function jolt(power = 1, at = null) {
    body.kick(power);
    uniforms.uFlash.value = 0;
    if (at) { uniforms.uShock.value.set(at.x, at.y, at.z, 0); }
    bloomKick = Math.max(bloomKick, 0.45 * power);
    camShake = Math.max(camShake, 0.6 * power);
  }
  function onDown(e) {
    if (e.button !== 0 || e.target.closest?.('button, a, input, textarea, select, label, [contenteditable], .modal-wrap, .msg, .composer, .rail, #auth-panel, .panel, .search-panel')) return;
    onPointer(e);
    if (pointerActive && (!login || morphK > 0.95)) jolt(1, uniforms.uMouse.value);
  }
  addEventListener('pointerdown', onDown);

  function render() {
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  const clock = new THREE.Clock();
  let raf = 0;
  let running = !reducedMotion;
  const assembleSeconds = login ? ASSEMBLE_SECONDS : 5;
  let elapsedAssemble = reducedMotion || handoff ? assembleSeconds : 0;
  let yaw = handoff?.yaw ?? 0;
  let morph = null;
  const headM = new THREE.Matrix4();

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    uniforms.uTime.value += dt;

    if (elapsedAssemble < assembleSeconds) {
      elapsedAssemble += dt;
      const p = Math.min(elapsedAssemble / assembleSeconds, 1);
      uniforms.uAssemble.value = p;
      opts.onProgress?.(p);
    }
    if (morph) morph(dt);
    const formed = Math.min(1, Math.max(0, (uniforms.uMorph.value - 0.6) / 0.5));
    const settled = Math.max(0, (uniforms.uAssemble.value - 0.85) / 0.15);
    brainSynapses.material.opacity = settled * 0.05 * Math.max(0, 1 - uniforms.uMorph.value * 4);
    skullSynapses.material.opacity = settled * 0.05 * formed;
    // a slow band of light sweeps down the bones every 11 s
    const span = top - bottom + 6;
    uniforms.uScan.value = top + 3 - ((uniforms.uTime.value % 11) / 11) * span;
    uniforms.uShock.value.w += dt;
    uniforms.uFlash.value += dt;

    // the body: breath, sway, the head after the pointer, the swinging arms
    body.step(dt, { look: [tiltX, tiltY], near: pointerActive ? near : near * 0.3 });
    for (let b = 0; b < BONE_COUNT; b++) boneMats[b].fromArray(body.matrices, b * 16);
    headM.fromArray(body.matrices, BONES.head * 16);
    skullSynapses.matrix.copy(headM);
    skullSynapses.matrixWorldNeedsUpdate = true;

    yaw += dt * 0.11;
    rig.rotation.y = view.yaw + Math.sin(yaw) * view.swing + tiltX * view.follow;
    rig.rotation.x += ((view.tilt - tiltY * view.lift) - rig.rotation.x) * 0.03;
    rig.rotation.z += ((tiltX * 0.01) - rig.rotation.z) * 0.03;
    const target = pointerActive ? 1 : 0;
    uniforms.uMouseStrength.value += (target - uniforms.uMouseStrength.value) * 0.08;

    // the camera breathes slowly in and out, and shudders after a jolt
    camShake *= Math.exp(-dt * 4);
    bloomKick *= Math.exp(-dt * 2.2);
    const t = uniforms.uTime.value;
    camera.position.set(
      Math.sin(t * 37) * camShake * 0.05,
      0.1 + Math.cos(t * 29) * camShake * 0.05,
      view.z * (1 + 0.012 * Math.sin(t * 0.21)) + (morph ? morphPush : 0),
    );
    if (bloom) bloom.strength = lerp(0.55, 0.95, login ? easeInOut(morphK) : 1) + bloomKick + morphGlow;
    render();
  }

  function onVisibility() {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (running && !raf) { clock.getDelta(); frame(); }
  }
  document.addEventListener('visibilitychange', onVisibility);

  let morphPush = 0, morphGlow = 0;
  if (handoff) setTimeout(() => jolt(0.55), 60); // it lands, and shudders
  if (running) frame();
  else {
    opts.onProgress?.(1);
    body.step(0);
    for (let b = 0; b < BONE_COUNT; b++) boneMats[b].fromArray(body.matrices, b * 16);
    brainSynapses.material.opacity = login ? 0.05 : 0;
    skullSynapses.material.opacity = login ? 0 : 0.05;
    render();
  }

  return {
    counts: countClusters(fig.brainCluster),
    pointCount: count,
    /** The brain unfolds into the skeleton while the camera moves to the chat's framing. */
    morphToFigure() {
      const save = () => {
        try { sessionStorage.setItem(HANDOFF, JSON.stringify({ at: Date.now(), yaw, time: uniforms.uTime.value })); } catch { /* private mode */ }
      };
      if (reducedMotion) { save(); return Promise.resolve(); }
      return new Promise((resolve) => {
        let t = 0;
        const SECONDS = 2.8;
        uniforms.uAssemble.value = 1; elapsedAssemble = assembleSeconds;
        morph = (dt) => {
          t = Math.min(t + dt / SECONDS, 1);
          uniforms.uMorph.value = t * 1.12; // the last points (feet, floor) need the extra
          uniforms.uMorphArc.value = 1.6;
          morphK = Math.min(1, Math.max(0, (t - 0.08) / 0.85));
          applyFrame(morphK);
          morphPush = Math.sin(Math.min(1, t * 1.3) * Math.PI) * 1.2; // the camera draws back to take it in
          morphGlow = Math.sin(t * Math.PI) * 0.8 + (t > 0.85 ? (t - 0.85) / 0.15 * 0.35 : 0);
          if (t >= 1) {
            morph = null; morphPush = 0; morphGlow = 0;
            jolt(0.8); // and the finished skeleton shudders into life
            save();
            setTimeout(resolve, 420);
          }
        };
      });
    },
    dispose() {
      cancelAnimationFrame(raf);
      running = false;
      removeEventListener('resize', resize);
      removeEventListener('pointermove', onPointer);
      removeEventListener('pointerdown', onDown);
      document.removeEventListener('visibilitychange', onVisibility);
      geometry.dispose(); material.dispose(); renderer.dispose();
    },
  };
}

function buildSynapses(positions, count, lines) {
  const verts = new Float32Array(lines * 6);
  let n = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let tries = 0; n < lines && tries < lines * 4; tries++) {
    const a = Math.floor(rnd() * count);
    let best = -1, bestD = 0.09; // max length² ≈ 0.3
    for (let k = 0; k < 24; k++) {
      const b = Math.floor(rnd() * count);
      const dx = positions[3 * a] - positions[3 * b];
      const dy = positions[3 * a + 1] - positions[3 * b + 1];
      const dz = positions[3 * a + 2] - positions[3 * b + 2];
      const d = dx * dx + dy * dy + dz * dz;
      if (b !== a && d < bestD && d > 0.004) { bestD = d; best = b; }
    }
    if (best < 0) continue;
    verts.set(positions.subarray(3 * a, 3 * a + 3), n * 6);
    verts.set(positions.subarray(3 * best, 3 * best + 3), n * 6 + 3);
    n++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(verts.subarray(0, n * 6), 3));
  const m = new THREE.LineBasicMaterial({
    color: 0xbfd4ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  return new THREE.LineSegments(g, m);
}

function countClusters(cluster) {
  const counts = new Array(12).fill(0);
  for (const c of cluster) counts[c]++;
  return counts;
}

// The figure: the brain in its skull, the skeleton and its nerves, dust in the air and a pool of
// light on the floor, all in one buffer so a single draw call renders it. Every point also knows
// where it sits in the big login brain (aBrain) and which bones carry it (aBone).
function buildFigure(count, login) {
  const nBrain = Math.round(count * 0.16), nDust = Math.round(count * 0.025), nFloor = Math.round(count * 0.045);
  const nBody = count - nBrain - nDust - nFloor;
  const raw = generateBrain(nBrain, 20261214);
  const inSkull = brainInSkull(raw.positions);
  const body = generateSkeleton(nBody, 20261215);
  const big = generateBrain(count, 20261216); // the login brain, made of every point
  const out = {
    brainCount: nBrain, brainCluster: big.cluster,
    position: new Float32Array(3 * count), color: new Float32Array(3 * count), aScatter: new Float32Array(3 * count),
    aNormal: new Float32Array(3 * count), aScale: new Float32Array(count), aDelay: new Float32Array(count),
    aKind: new Float32Array(count), aPath: new Float32Array(count).fill(-1), aRand: new Float32Array(count),
    aBrain: big.positions, aBrainColor: big.colors, aBone: new Float32Array(3 * count), aMorphDelay: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    out.aRand[i] = s - Math.floor(s);
  }
  const height = SKELETON.top - SKELETON.bottom, midY = (SKELETON.top + SKELETON.bottom) / 2;
  let seed = 99;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const bone = (o, [a, b, w]) => out.aBone.set([a, b, w], 3 * o);

  // brain first: it lights up, then the body forms from the head down
  out.position.set(inSkull.positions);
  out.aNormal.set(inSkull.normals);
  out.color.set(raw.colors);
  for (let i = 0; i < nBrain; i++) {
    out.aScatter[3 * i] = raw.scatter[3 * i] * 2.5;
    out.aScatter[3 * i + 1] = raw.scatter[3 * i + 1] * 2.5;
    out.aScatter[3 * i + 2] = raw.scatter[3 * i + 2] * 2.5;
    out.aScale[i] = 0.3;
    out.aDelay[i] = rnd() * 0.12;
    out.aMorphDelay[i] = rnd() * 0.08;
    bone(i, [BONES.head, BONES.head, 0]);
  }
  let o = nBrain;
  out.position.set(body.positions, 3 * o);
  out.aNormal.set(body.normals, 3 * o);
  out.aScatter.set(body.scatter, 3 * o);
  const K = SKELETON.cm;
  for (let i = 0; i < nBody; i++, o++) {
    const nerve = body.part[i] === PARTS.nerves;
    const x = body.positions[3 * i], y = body.positions[3 * i + 1], z = body.positions[3 * i + 2];
    out.color.fill(body.shade[i], 3 * o, 3 * o + 3);
    out.aKind[o] = nerve ? 2 : 1;
    out.aPath[o] = body.path[i];
    out.aScale[o] = nerve ? 0.75 : 1;
    const down = (SKELETON.top - y) / height;
    out.aDelay[o] = 0.1 + 0.4 * down + rnd() * 0.05;
    out.aMorphDelay[o] = 0.06 + 0.46 * down + rnd() * 0.05;
    bone(o, skinWeights(body.part[i], x / K, y / K, z / K));
  }
  // dust: a column of motes around the figure
  for (let i = 0; i < nDust; i++, o++) {
    out.position.set([(rnd() - 0.5) * 22, midY + (rnd() - 0.5) * 2, (rnd() - 0.5) * 14], 3 * o);
    out.aScatter.set([(rnd() - 0.5) * 40, midY + (rnd() - 0.5) * 40, (rnd() - 0.5) * 30], 3 * o);
    out.color.fill(0.15 + rnd() * 0.35, 3 * o, 3 * o + 3);
    out.aKind[o] = 3;
    out.aScale[o] = 0.5 + rnd() * 0.6;
    out.aDelay[o] = 0.3 + rnd() * 0.2;
    out.aMorphDelay[o] = 0.2 + rnd() * 0.4;
    bone(o, [BONES.still, BONES.still, 0]);
  }
  // floor: denser and brighter right under the feet
  for (let i = 0; i < nFloor; i++, o++) {
    const r = -Math.log(1 - rnd() * 0.98) * 1.6, a = rnd() * Math.PI * 2;
    const x = Math.cos(a) * r * 1.3, z = Math.sin(a) * r;
    out.position.set([x, SKELETON.bottom - 0.05, z], 3 * o);
    out.aScatter.set([x * 3, SKELETON.bottom - 6 - rnd() * 6, z * 3], 3 * o);
    out.aNormal.set([0, 1, 0], 3 * o);
    out.color.fill(0.55 * Math.exp(-r * 0.45) + 0.03, 3 * o, 3 * o + 3);
    out.aKind[o] = 4;
    out.aScale[o] = 0.7;
    out.aDelay[o] = 0.45 + rnd() * 0.1;
    out.aMorphDelay[o] = 0.5 + rnd() * 0.12;
    bone(o, [BONES.still, BONES.still, 0]);
  }
  // the login page assembles the brain, not the body: everything flies in to its brain position
  if (login) {
    out.aScatter = big.scatter;
    for (let i = 0; i < count; i++) out.aDelay[i] = out.aRand[i] * 0.4;
  }
  return out;
}
