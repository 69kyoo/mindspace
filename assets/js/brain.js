// The living brain behind the login panel: a WebGL point cloud that assembles,
// breathes, follows the pointer and can fly the camera inside on success.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { generateBrain } from './lib/brainShape.js';
import { generateSkeleton, brainInSkull, SKELETON, PARTS } from './lib/skeleton.js';
import { pointBudget } from './lib/pointBudget.js';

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
  uniform float uMono;
  uniform float uScan;
  uniform vec3 uLight;
  attribute vec3 aScatter;
  attribute vec3 aNormal;
  attribute float aRand;
  attribute float aScale;
  attribute float aDelay;
  attribute float aKind; // 0 brain, 1 bone, 2 nerve, 3 dust, 4 floor
  attribute float aPath; // nerves: cm from the brain
  varying vec3 vColor;
  varying float vAlpha;

  float easeOutCubic(float t) { return 1.0 - pow(1.0 - t, 3.0); }

  void main() {
    float p = easeOutCubic(clamp((uAssemble - aDelay) / uWindow, 0.0, 1.0));
    vec3 pos = mix(aScatter, position, p);

    if (aKind < 0.5) {
      // breathing: tiny radial pulse, offset per point
      pos += normalize(position + 1e-4) * sin(uTime * 1.3 + aRand * 40.0) * 0.008 * p;
    } else if (aKind > 2.5 && aKind < 3.5) {
      // dust: drifts slowly upward and sways, wrapping around
      pos.y = position.y + mod(uTime * (0.12 + aRand * 0.2) + aRand * 40.0, 34.0) - 17.0;
      pos.x += sin(uTime * 0.3 + aRand * 20.0) * 0.4;
      pos.z += cos(uTime * 0.25 + aRand * 17.0) * 0.4;
    }

    // pointer ripple: push nearby points outward, with a travelling ring
    float d = distance(pos, uMouse);
    float push = (1.0 - smoothstep(0.0, uRipple, d)) * uMouseStrength;
    float ring = sin(d * 26.0 / uRipple * 0.42 - uTime * 7.0) * 0.5 + 0.5;
    pos += normalize(pos - uMouse + 1e-4) * push * (0.12 + 0.08 * ring) * uRipple / 0.42;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + aRand * 2.5) + aRand * 90.0);
    float size = uSize * aScale * uPixelRatio * (0.6 + aRand * 0.8) * (1.0 + push * 1.5) / -mv.z;

    // the nervous system fires from the brain outward: a pulse every 2 s, travelling 65 cm/s
    float ph = mod(uTime * 65.0 - aPath, 130.0);
    float pulse = aPath < 0.0 ? 0.0 : exp(-ph * 0.075) * smoothstep(0.0, 1.5, ph);
    float source = exp(-mod(uTime * 65.0, 130.0) * 0.03); // the brain flares as each pulse leaves

    if (aKind < 0.5) {
      vec3 c = color;
      if (uMono > 0.5) {
        float l = dot(c, vec3(0.3, 0.5, 0.2));
        float spark = pow(max(0.0, sin(uTime * 0.8 + aRand * 311.0)), 80.0) * 3.0;
        c = mix(vec3(l), vec3(0.8, 0.9, 1.0), 0.6) * (0.4 + 0.45 * source + spark);
      }
      vColor = c * (1.0 + push * 1.2);
      vAlpha = twinkle * mix(0.3, 1.0, p);
    } else if (aKind < 1.5) {
      // bone: lit like an x-ray: soft key light plus a bright rim along every silhouette
      vec3 n = normalize(normalMatrix * aNormal);
      vec3 v = normalize(-mv.xyz);
      float rim = pow(1.0 - abs(dot(n, v)), 2.4);
      float key = max(dot(n, uLight), 0.0);
      float scan = exp(-pow((position.y - uScan) / 0.45, 2.0));
      float lum = color.r * (0.1 + 0.4 * key + 1.35 * rim + 0.8 * scan);
      vColor = vec3(0.82, 0.88, 0.97) * lum * (1.0 + push);
      vAlpha = mix(0.0, 1.0, p) * (0.88 + 0.12 * twinkle);
    } else if (aKind < 2.5) {
      vColor = vec3(0.72, 0.86, 1.0) * color.r * (0.1 + 5.0 * pulse);
      size *= 1.0 + 2.6 * pulse;
      vAlpha = mix(0.0, 1.0, p);
    } else if (aKind < 3.5) {
      vColor = vec3(0.75, 0.82, 0.95) * color.r * (0.5 + 0.5 * sin(uTime * 0.7 + aRand * 50.0));
      vAlpha = p * 0.6;
    } else {
      // floor: a pool of light under the feet, shimmering faintly
      vColor = vec3(0.7, 0.8, 0.95) * color.r * (0.8 + 0.2 * sin(uTime * 1.1 + aRand * 60.0) + 0.6 * source);
      vAlpha = p;
    }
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

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ onProgress?: (p: number) => void, budget?: number, skeleton?: boolean, layout?: 'panel' | 'right' }} [opts]
 *   skeleton: a standing human skeleton forms around the brain (the brain in its skull). layout 'right': the whole figure sits,
 *   fully visible, in the right part of the screen (forum); 'panel' (default): beside #auth-panel.
 * @returns {{ flyThrough(): Promise<void>, dispose(): void, counts: number[], pointCount: number } | null}
 */
export function startBrain(canvas, opts = {}) {
  if (!webglAvailable()) return null;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = opts.budget ?? pointBudget({
    width: innerWidth,
    deviceMemory: navigator.deviceMemory,
    reducedMotion,
  });

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const pixelRatio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 100);
  camera.position.set(0, 0.1, CAMERA_Z);

  const fig = opts.skeleton ? buildFigure(count) : null;
  const brainCount = fig ? fig.brainCount : count;
  const brain = fig ? fig.brain : generateBrain(count, 20261214);
  const geometry = new THREE.BufferGeometry();
  const rand = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    rand[i] = s - Math.floor(s);
  }
  const attr = (name, data, size) => geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
  attr('aRand', rand, 1);
  if (fig) {
    for (const [name, size] of [['position', 3], ['color', 3], ['aScatter', 3], ['aNormal', 3], ['aScale', 1], ['aDelay', 1], ['aKind', 1], ['aPath', 1]]) attr(name, fig[name], size);
  } else {
    // the login brain: everything as it always was
    attr('position', brain.positions, 3);
    attr('color', brain.colors, 3);
    attr('aScatter', brain.scatter, 3);
    attr('aNormal', new Float32Array(3 * count), 3);
    attr('aScale', new Float32Array(count).fill(1), 1);
    attr('aDelay', rand.map((r) => r * 0.4), 1);
    attr('aKind', new Float32Array(count), 1);
    attr('aPath', new Float32Array(count).fill(-1), 1);
  }

  const uniforms = {
    uTime: { value: 0 },
    uAssemble: { value: reducedMotion ? 1 : 0 },
    uWindow: { value: fig ? 0.45 : 0.6 },
    uRipple: { value: fig ? 1.4 : 0.42 },
    uMono: { value: fig ? 1 : 0 },
    uScan: { value: 99 },
    uLight: { value: new THREE.Vector3(-0.45, 0.75, 0.5).normalize() },
    uSize: { value: 0 },
    uPixelRatio: { value: pixelRatio },
    uMouse: { value: new THREE.Vector3(99, 99, 99) },
    uMouseStrength: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader,
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  // the rig turns the whole figure about its own centre; the brain stays at the points' origin
  const rig = new THREE.Group();
  const baseYaw = fig ? -0.42 : BASE_YAW; // skeleton: three-quarter view, facing the chat
  const baseTilt = fig ? -0.03 : 0.08; // seen from a little below: monumental
  rig.rotation.set(baseTilt, baseYaw, 0);
  const top = fig ? SKELETON.top : 1.1, bottom = fig ? SKELETON.bottom - 0.4 : -1.1;
  const halfH = (top - bottom) / 2, halfW = fig ? SKELETON.halfWidth : 1.6;
  points.position.y = -(top + bottom) / 2;
  rig.add(points);
  scene.add(rig);
  const baseSize = fig ? 11 : count > 15000 ? 10 : 15;
  uniforms.uSize.value = baseSize;

  // faint synapses between nearby points; fade in once the brain has formed
  const synapses = buildSynapses(fig ? fig.position : brain.positions, brainCount, Math.round(brainCount / 90));
  points.add(synapses);

  const useBloom = count > 9000;
  let composer = null;
  let bloom = null;
  if (useBloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = fig ? new UnrealBloomPass(new THREE.Vector2(1, 1), 0.95, 0.55, 0.1)
      : new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.4, 0.18);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  let fitZ = CAMERA_Z;
  let fly = null;
  let yaw = 0;

  // layout: centre the brain in the space the panel leaves free
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    if (opts.layout === 'right') {
      // forum: the whole figure, smaller and further back, in the right ~40% (centred on phones)
      const desktop = w >= 900;
      const free = desktop ? 0.4 : 1;
      camera.setViewOffset(w, h, desktop ? -(w * (1 - free)) / 2 : 0, 0, w, h);
      camera.updateProjectionMatrix();
      fitZ = Math.max(CAMERA_Z, halfW / (tan * camera.aspect * free * 0.8), halfH / (tan * 0.84));
      // far away points would shrink to nothing: grow them with the distance
      uniforms.uSize.value = baseSize * Math.max(1, fitZ / 8.5);
      if (!fly) camera.position.z = fitZ;
      if (reducedMotion) render();
      return;
    }
    const panel = document.getElementById('auth-panel');
    const rect = panel?.getBoundingClientRect() ?? { width: 0, height: 0 };
    const desktop = w >= 768;
    if (desktop) camera.setViewOffset(w, h, -rect.width / 2, 0, w, h);
    else camera.setViewOffset(w, h, 0, rect.height / 2, w, h);
    camera.updateProjectionMatrix();
    // pull the camera back until the brain (half-size ≈ 1.5 × 1.2) fits the free area
    const fracW = desktop ? (w - rect.width) / w : 1;
    const fracH = desktop ? 1 : Math.max(0.25, (h - rect.height) / h);
    fitZ = Math.max(CAMERA_Z, 1.5 / (tan * camera.aspect * fracW * 0.82), 1.2 / (tan * fracH * 0.82));
    if (!fly) camera.position.z = fitZ;
    if (reducedMotion) render();
  }
  addEventListener('resize', resize);
  resize();

  // pointer → point in the brain's local space
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const sphere = new THREE.Sphere(new THREE.Vector3(), fig ? 4 : 1.25);
  const hit = new THREE.Vector3();
  let pointerActive = false;
  let tiltX = 0, tiltY = 0;
  function onPointer(e) {
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    tiltX = ndc.x; tiltY = ndc.y;
    raycaster.setFromCamera(ndc, camera);
    points.getWorldPosition(sphere.center);
    pointerActive = !!raycaster.ray.intersectSphere(sphere, hit);
    if (pointerActive) uniforms.uMouse.value.copy(points.worldToLocal(hit.clone()));
  }
  addEventListener('pointermove', onPointer);
  addEventListener('pointerleave', () => { pointerActive = false; });

  function render() {
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  const clock = new THREE.Clock();
  let raf = 0;
  let running = !reducedMotion;
  const assembleSeconds = fig ? 5 : ASSEMBLE_SECONDS;
  let elapsedAssemble = reducedMotion ? assembleSeconds : 0;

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
    synapses.material.opacity = Math.max(0, (uniforms.uAssemble.value - 0.85) / 0.15) * 0.05;
    if (fig) {
      // a slow band of light sweeps down the bones every 11 s
      const span = top - bottom + 6;
      uniforms.uScan.value = top + 3 - ((uniforms.uTime.value % 11) / 11) * span;
    }

    yaw += dt * 0.11;
    rig.rotation.y = baseYaw + Math.sin(yaw) * (fig ? 0.3 : 0.35) + tiltX * (fig ? 0.15 : 0.25);
    rig.rotation.x += ((baseTilt - tiltY * (fig ? 0.03 : 0.1)) - rig.rotation.x) * 0.03;
    rig.rotation.z += ((tiltX * (fig ? 0.01 : 0.05)) - rig.rotation.z) * 0.03;
    const target = pointerActive ? 1 : 0;
    uniforms.uMouseStrength.value += (target - uniforms.uMouseStrength.value) * 0.08;

    if (fly) fly(dt);
    render();
  }

  function onVisibility() {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else if (running && !raf) { clock.getDelta(); frame(); }
  }
  document.addEventListener('visibilitychange', onVisibility);

  if (running) frame();
  else { opts.onProgress?.(1); synapses.material.opacity = 0.05; render(); }

  return {
    counts: fig ? [] : countClusters(brain.cluster),
    pointCount: count,
    flyThrough() {
      if (reducedMotion) return Promise.resolve();
      return new Promise((resolve) => {
        let t = 0;
        const fromZ = camera.position.z;
        const fromBloom = bloom?.strength ?? 0;
        fly = (dt) => {
          t = Math.min(t + dt / 1.1, 1);
          const e = t * t * t; // easeInCubic
          camera.position.z = fromZ + (0.15 - fromZ) * e;
          yaw += dt * 1.2 * e;
          if (bloom) bloom.strength = fromBloom + 2.2 * e;
          if (t >= 1) { fly = null; resolve(); }
        };
      });
    },
    dispose() {
      cancelAnimationFrame(raf);
      running = false;
      removeEventListener('resize', resize);
      removeEventListener('pointermove', onPointer);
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

// The forum figure: the brain in its skull, the skeleton and its nerves, dust in the air and a
// pool of light on the floor, all in one buffer so a single draw call renders it.
function buildFigure(count) {
  const nBrain = Math.round(count * 0.16), nDust = Math.round(count * 0.025), nFloor = Math.round(count * 0.045);
  const nBody = count - nBrain - nDust - nFloor;
  const raw = generateBrain(nBrain, 20261214);
  const inSkull = brainInSkull(raw.positions);
  const body = generateSkeleton(nBody, 20261215);
  const out = {
    brainCount: nBrain, brain: raw,
    position: new Float32Array(3 * count), color: new Float32Array(3 * count), aScatter: new Float32Array(3 * count),
    aNormal: new Float32Array(3 * count), aScale: new Float32Array(count), aDelay: new Float32Array(count),
    aKind: new Float32Array(count), aPath: new Float32Array(count).fill(-1),
  };
  const height = SKELETON.top - SKELETON.bottom, midY = (SKELETON.top + SKELETON.bottom) / 2;
  let seed = 99;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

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
  }
  let o = nBrain;
  out.position.set(body.positions, 3 * o);
  out.aNormal.set(body.normals, 3 * o);
  out.aScatter.set(body.scatter, 3 * o);
  for (let i = 0; i < nBody; i++, o++) {
    const nerve = body.part[i] === PARTS.nerves;
    const y = body.positions[3 * i + 1];
    out.color.fill(body.shade[i], 3 * o, 3 * o + 3);
    out.aKind[o] = nerve ? 2 : 1;
    out.aPath[o] = body.path[i];
    out.aScale[o] = nerve ? 0.75 : 1;
    out.aDelay[o] = 0.1 + 0.4 * ((SKELETON.top - y) / height) + rnd() * 0.05;
  }
  // dust: a column of motes around the figure
  for (let i = 0; i < nDust; i++, o++) {
    out.position.set([(rnd() - 0.5) * 22, midY + (rnd() - 0.5) * 2, (rnd() - 0.5) * 14], 3 * o);
    out.aScatter.set([(rnd() - 0.5) * 40, midY + (rnd() - 0.5) * 40, (rnd() - 0.5) * 30], 3 * o);
    out.color.fill(0.15 + rnd() * 0.35, 3 * o, 3 * o + 3);
    out.aKind[o] = 3;
    out.aScale[o] = 0.5 + rnd() * 0.6;
    out.aDelay[o] = 0.3 + rnd() * 0.2;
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
  }
  return out;
}
