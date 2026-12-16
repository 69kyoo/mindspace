// Light spills from the brightest stars (a small chain of blurred halvings), then one pass turns
// the sum of all light into a picture.
import * as THREE from 'three';
import { SIM_VERT } from './shaders.js';

/** A material for a pass that covers the whole target. */
export const fullScreen = (fragmentShader, uniforms, extra = {}) => new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: `precision highp float; precision highp int;\n${SIM_VERT}`, fragmentShader, uniforms,
  depthTest: false, depthWrite: false, ...extra,
});

const DOWN = /* glsl */ `
  precision highp float; uniform sampler2D t; uniform float uCut; out vec4 o;
  void main() {
    vec2 px = 1.0 / vec2(textureSize(t, 0)), uv = gl_FragCoord.xy * 2.0 * px;
    vec3 c = texture(t, uv).rgb * 4.0;
    c += texture(t, uv + px).rgb + texture(t, uv - px).rgb + texture(t, uv + vec2(px.x, -px.y)).rgb + texture(t, uv + vec2(-px.x, px.y)).rgb;
    c /= 8.0;
    if (uCut > 0.0) { float l = max(c.r, max(c.g, c.b)); c = min(c, 6.0) * smoothstep(uCut * 0.5, uCut * 2.0, l); }
    o = vec4(c, 1.0);
  }`;
const UP = /* glsl */ `
  precision highp float; uniform sampler2D t; uniform vec2 uTo; out vec4 o;
  void main() {
    vec2 px = 1.0 / vec2(textureSize(t, 0)), uv = gl_FragCoord.xy / uTo;
    vec3 c = vec3(0.0);
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture(t, uv + vec2(i, j) * px).rgb * float((2 - abs(i)) * (2 - abs(j)));
    o = vec4(c / 16.0 * 0.85, 1.0);
  }`;
const MIX = /* glsl */ `
  precision highp float; uniform sampler2D tScene, tBloom; uniform float uBloom, uFade; uniform vec2 uRes; uniform vec3 uGround; out vec4 o;
  float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 uv = gl_FragCoord.xy / uRes;
    vec3 c = texture(tScene, uv).rgb;
    if (uBloom > 0.0) c += texture(tBloom, uv).rgb * uBloom;
    float l = max(c.r, max(c.g, c.b));
    vec3 t = 1.0 - exp(-c * 1.15);
    t = mix(t, vec3(1.0 - exp(-l * 1.15)), smoothstep(1.2, 5.0, l) * 0.6); // the brightest go white
    t = pow(t, vec3(0.80));
    vec2 q = uv - 0.5; t *= 1.0 - dot(q, q) * 0.45;
    o = vec4(uGround + t * uFade + (h(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
  }`;

export function createPost(renderer, shared) {
  const cam = new THREE.Camera(), tri = new THREE.BufferGeometry();
  tri.setDrawRange(0, 3);
  const mesh = new THREE.Mesh(tri);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const target = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const main = target(), chain = Array.from({ length: 5 }, target);
  const down = fullScreen(DOWN, { t: { value: null }, uCut: { value: 0 } });
  const up = fullScreen(UP, { t: { value: null }, uTo: { value: new THREE.Vector2() } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  const mix = fullScreen(MIX, {
    tScene: { value: main.texture }, tBloom: { value: chain[0].texture }, uBloom: { value: 0.5 }, uFade: { value: 1 },
    uRes: shared.uRes, uGround: { value: new THREE.Vector3(0.0118, 0.0157, 0.0275) },
  });
  const draw = (material, to) => { mesh.material = material; renderer.setRenderTarget(to); renderer.render(scene, cam); };
  return {
    main, draw, mix,
    resize(w, h) {
      main.setSize(w, h);
      for (const t of chain) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); t.setSize(w, h); }
    },
    finish() {
      if (mix.uniforms.uBloom.value > 0) {
        chain.forEach((t, i) => { down.uniforms.t.value = (i ? chain[i - 1] : main).texture; down.uniforms.uCut.value = i ? 0 : 0.55; draw(down, t); });
        for (let i = chain.length - 1; i > 0; i--) {
          up.uniforms.t.value = chain[i].texture; up.uniforms.uTo.value.set(chain[i - 1].width, chain[i - 1].height);
          draw(up, chain[i - 1]);
        }
      }
      draw(mix, null);
    },
    dispose() { main.dispose(); chain.forEach((t) => t.dispose()); for (const m of [down, up, mix]) m.dispose(); tri.dispose(); },
  };
}
