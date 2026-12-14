// The living brain behind the login panel: a WebGL point cloud that assembles,
// breathes, follows the pointer and can fly the camera inside on success.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { generateBrain } from './lib/brainShape.js';
import { generateSkeleton, SKELETON } from './lib/skeleton.js';
import { pointBudget } from './lib/pointBudget.js';

const ASSEMBLE_SECONDS = 3.2;
const BASE_YAW = -Math.PI / 2 + 0.12; // side profile, like the reference
const CAMERA_Z = 5.4;

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uAssemble;
  uniform float uSize;
  uniform float uPixelRatio;
  uniform vec3 uMouse;
  uniform float uMouseStrength;
  attribute vec3 aScatter;
  attribute float aRand;
  attribute float aScale;
  varying vec3 vColor;
  varying float vAlpha;

  float easeOutCubic(float t) { return 1.0 - pow(1.0 - t, 3.0); }

  void main() {
    float start = aRand * 0.4;
    float p = easeOutCubic(clamp((uAssemble - start) / 0.6, 0.0, 1.0));
    vec3 pos = mix(aScatter, position, p);

    // breathing: tiny radial pulse, offset per point
    pos += normalize(position + 1e-4) * sin(uTime * 1.3 + aRand * 40.0) * 0.008 * p;

    // pointer ripple: push nearby points outward, with a travelling ring
    float d = distance(pos, uMouse);
    float push = (1.0 - smoothstep(0.0, 0.42, d)) * uMouseStrength;
    float ring = sin(d * 26.0 - uTime * 7.0) * 0.5 + 0.5;
    pos += normalize(pos - uMouse + 1e-4) * push * (0.12 + 0.08 * ring);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;

    float twinkle = 0.75 + 0.25 * sin(uTime * (1.5 + aRand * 2.5) + aRand * 90.0);
    gl_PointSize = uSize * aScale * uPixelRatio * (0.6 + aRand * 0.8) * (1.0 + push * 1.5) / -mv.z;

    vColor = color * (1.0 + push * 1.2);
    vAlpha = twinkle * mix(0.3, 1.0, p);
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

  const boneCount = opts.skeleton ? Math.round(count * 0.72) : 0;
  const brainCount = count - boneCount;
  const brain = generateBrain(brainCount, 20261214);
  const all = { positions: brain.positions, colors: brain.colors, scatter: brain.scatter };
  if (boneCount) {
    const bones = generateSkeleton(boneCount, 20261215);
    for (const key of ['positions', 'colors', 'scatter']) {
      const joined = new Float32Array(3 * count);
      joined.set(brain[key]);
      joined.set(bones[key], 3 * brainCount);
      all[key] = joined;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(all.positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(all.colors, 3));
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(all.scatter, 3));
  const rand = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    rand[i] = s - Math.floor(s);
  }
  geometry.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
  // with a skeleton the small brain keeps fine points (so its colours don't melt into white)
  const scale = new Float32Array(count).fill(1);
  if (boneCount) scale.fill(0.32, 0, brainCount);
  geometry.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));

  const uniforms = {
    uTime: { value: 0 },
    uAssemble: { value: reducedMotion ? 1 : 0 },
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
  const baseYaw = boneCount ? -0.45 : BASE_YAW; // skeleton: three-quarter view, facing the chat
  rig.rotation.set(0.04, baseYaw, 0);
  const top = boneCount ? SKELETON.top : 1.1, bottom = boneCount ? SKELETON.bottom : -1.1;
  const halfH = (top - bottom) / 2, halfW = boneCount ? SKELETON.halfWidth : 1.6;
  points.position.y = -(top + bottom) / 2;
  rig.add(points);
  scene.add(rig);
  const baseSize = boneCount ? 13 : count > 15000 ? 10 : 15;
  uniforms.uSize.value = baseSize;

  // faint synapses between nearby points; fade in once the brain has formed
  const synapses = buildSynapses(brain.positions, brainCount, Math.round(brainCount / 90));
  points.add(synapses);

  const useBloom = count > 9000;
  let composer = null;
  let bloom = null;
  if (useBloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), opts.layout === 'right' ? 0.8 : 0.55, 0.4, 0.18);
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
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1.25);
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
  let elapsedAssemble = reducedMotion ? ASSEMBLE_SECONDS : 0;

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    uniforms.uTime.value += dt;

    if (elapsedAssemble < ASSEMBLE_SECONDS) {
      elapsedAssemble += dt;
      const p = Math.min(elapsedAssemble / ASSEMBLE_SECONDS, 1);
      uniforms.uAssemble.value = p;
      opts.onProgress?.(p);
    }
    synapses.material.opacity = Math.max(0, (uniforms.uAssemble.value - 0.85) / 0.15) * 0.05;

    yaw += dt * 0.11;
    rig.rotation.y = baseYaw + Math.sin(yaw) * 0.35 + tiltX * 0.25;
    rig.rotation.x += (((boneCount ? 0.04 : 0.08) - tiltY * (boneCount ? 0.04 : 0.1)) - rig.rotation.x) * 0.03;
    rig.rotation.z += ((tiltX * (boneCount ? 0.02 : 0.05)) - rig.rotation.z) * 0.03;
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
    counts: countClusters(brain.cluster),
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
