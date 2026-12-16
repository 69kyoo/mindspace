// GLSL of the figure. `BODY` finds where a particle belongs at this moment (which structure, how
// far it has flown, how the body is posed); the simulation and every drawing share it.

export const BODY = /* glsl */ `
  uniform sampler2D uPosA, uPosB;   // xyz, path (cm from the source, -1 none)
  uniform sampler2D uAttA, uAttB;   // normal (octahedral), openness, kind
  uniform sampler2D uSkinA, uSkinB; // bone a, bone b, weight of b, region
  uniform float uMorph;             // 0: structure A, 1: structure B
  uniform vec3 uMorphFrom;          // the change starts here and spreads
  uniform float uSwirl;
  uniform mat4 uBone[13];
  uniform vec4 uHeartA, uHeartB;    // the heart's centre and size in each structure
  uniform float uBeatPhase, uBeatPower;
  uniform float uTime;

  struct Star { vec3 pos; vec3 n; float open; float path; float kind; float region; float flight; float kindFrom; float regionFrom; float m; };

  float hash(float n) { return fract(sin(n * 12.9898 + 78.233) * 43758.5453); }
  vec3 octa(vec2 e) {
    e = e * 2.0 - 1.0;
    vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y));
    if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x < 0.0 ? -1.0 : 1.0, v.y < 0.0 ? -1.0 : 1.0);
    return normalize(v);
  }
  // lub-dub, reaching each part of the heart a little later the farther it lies from the pacemaker
  float beatAt(float path) {
    float t = fract(uBeatPhase - max(path, 0.0) * 0.008);
    return exp(-pow((t - 0.10) / 0.055, 2.0)) + 0.55 * exp(-pow((t - 0.30) / 0.06, 2.0));
  }
  void place(sampler2D P, sampler2D A, sampler2D S, ivec2 uv, vec4 heart, out vec3 pos, out vec3 n, out vec4 att, out float path, out float region) {
    vec4 p = texelFetch(P, uv, 0); att = texelFetch(A, uv, 0);
    vec4 s = texelFetch(S, uv, 0);
    float kind = floor(att.w * 255.0 + 0.5);
    pos = p.xyz; n = octa(att.xy); path = p.w; region = floor(s.w * 255.0 + 0.5);
    if (kind > 4.5 && kind < 7.5) {
      float b = beatAt(path) * uBeatPower * (kind < 5.5 ? 1.0 : 0.45);
      pos -= (pos - heart.xyz) * 0.075 * b;
    }
    mat4 bone = uBone[int(s.x * 255.0 + 0.5)] * (1.0 - s.z) + uBone[int(s.y * 255.0 + 0.5)] * s.z;
    pos = (bone * vec4(pos, 1.0)).xyz; n = normalize(mat3(bone) * n);
    if (kind > 2.5 && kind < 3.5) { // motes drift up, wrapping round
      float r = hash(p.x * 31.7 + p.z * 17.3);
      pos.y = mod(p.y + uTime * (0.05 + r * 0.09) + 11.0, 22.0) - 11.0;
      pos.x += sin(uTime * 0.13 + r * 40.0) * 0.5; pos.z += cos(uTime * 0.11 + r * 23.0) * 0.5;
    }
  }
  Star star(int id) {
    ivec2 uv = ivec2(id % WIDTH, id / WIDTH);
    Star s; vec4 att = vec4(0.0); float r = hash(float(id)); s.path = -1.0; s.region = 0.0; s.pos = s.n = vec3(0.0);
    place(uPosB, uAttB, uSkinB, uv, uHeartB, s.pos, s.n, att, s.path, s.region);
    s.open = att.z; s.kind = floor(att.w * 255.0 + 0.5);
    s.flight = 0.0; s.m = 1.0; s.kindFrom = s.kind; s.regionFrom = s.region;
    if (uMorph < 1.0) {
      vec3 a, na; vec4 aa; float pa, ra;
      place(uPosA, uAttA, uSkinA, uv, uHeartA, a, na, aa, pa, ra);
      float start = min(distance(a, uMorphFrom) / 18.0, 1.0) * 0.42 + r * 0.14;
      float t = clamp((uMorph - start) / 0.44, 0.0, 1.0);
      float m = t * t * t * (t * (6.0 * t - 15.0) + 10.0);
      float f = sin(m * 3.14159265);
      vec3 p = mix(a, s.pos, m);
      // in flight: a turning stream, opened out and drawn into strands
      float ang = f * uSwirl * (0.5 + r) ; float c = cos(ang), sn = sin(ang);
      p.xz = mat2(c, -sn, sn, c) * p.xz;
      vec3 w = p * 0.42 + vec3(0.0, uTime * 0.2, 0.0);
      p += f * uSwirl * 0.9 * vec3(sin(w.y * 1.7 + 1.3) + cos(w.z * 1.3), sin(w.z * 1.5 + 0.7) + cos(w.x * 1.9), sin(w.x * 1.6 + 2.1) + cos(w.y * 1.4)) * (0.35 + r * 0.6);
      s.pos = p; s.n = normalize(mix(na, s.n, m) + 1e-4);
      s.open = mix(aa.z, s.open, m); s.flight = f; s.m = m; s.kindFrom = floor(aa.w * 255.0 + 0.5); s.regionFrom = ra;
      if (m < 0.5) s.path = pa;
    }
    return s;
  }
`;

// --- the simulation: every particle has an offset from its place, a velocity and a warmth --------
export const SIM_VERT = /* glsl */ `void main() { vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(p, 0.0, 1.0); }`;
export const SIM_FRAG = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D;
  layout(location = 0) out vec4 oOff;
  layout(location = 1) out vec4 oVel;
  uniform sampler2D uOff, uVel;
  uniform float uDt, uReset;
  uniform vec3 uRayO, uRayD;       // the pointer, as a ray through the figure
  uniform float uTouch, uTouchR;   // how strongly and how widely it stirs
  uniform vec4 uWaveO[4];          // where a wave started, its age
  uniform vec4 uWaveP[4];          // speed, width, push, warmth
  ${BODY}
  void main() {
    if (uReset > 0.5) { oOff = vec4(0.0); oVel = vec4(0.0); return; }
    ivec2 uv = ivec2(gl_FragCoord.xy); int id = uv.y * WIDTH + uv.x;
    vec4 o = texelFetch(uOff, uv, 0); vec3 v = texelFetch(uVel, uv, 0).xyz;
    Star s = star(id); float r = hash(float(id) + 0.5);
    bool loose = s.kind > 2.5 && s.kind < 3.5;
    vec3 p = s.pos + o.xyz, force = -o.xyz * (loose ? 5.0 : mix(26.0, 62.0, r));
    // the pointer: pushes the nearest aside, draws a wider ring in, and stirs both round itself
    vec3 toRay = p - uRayO; float along = dot(toRay, uRayD); vec3 away = toRay - uRayD * along; float d = length(away);
    float q = d / uTouchR, near = exp(-q * q * 2.4) * uTouch;
    vec3 out_ = away / max(d, 1e-4);
    force += out_ * near * 34.0 * uTouchR * (1.0 - q * 0.9) + cross(uRayD, out_) * near * 20.0 * uTouchR;
    float warm = o.w * exp(-uDt * 1.5) + near * uDt * 5.0;
    for (int i = 0; i < 4; i++) {
      if (uWaveO[i].w < 0.0) continue;
      vec3 w = p - uWaveO[i].xyz; float l = length(w), age = uWaveO[i].w;
      float shell = exp(-pow((l - age * uWaveP[i].x) / uWaveP[i].y, 2.0)) * exp(-age * 1.1);
      force += (w / max(l, 1e-3)) * shell * uWaveP[i].z * (0.6 + 0.8 * r);
      warm += shell * uWaveP[i].w * uDt * 8.0;
    }
    v = (v + force * uDt) * exp(-uDt * (loose ? 1.6 : mix(3.0, 5.5, r)));
    oOff = vec4(clamp(o.xyz + v * uDt, -6.0, 6.0), min(warm, 1.6)); oVel = vec4(v, 0.0);
  }
`;

// --- drawing -------------------------------------------------------------------------------------
const LOOK = /* glsl */ `
  uniform mat4 modelViewMatrix, projectionMatrix;
  uniform sampler2D uOff;
  uniform float uSim, uPixel;        // uPixel: pixels per world unit at distance 1
  uniform vec3 uKey;
  uniform vec4 uTint[REGIONS];       // rgb, light added to the region just now
  uniform float uDimAll, uFocusOn, uFocusDist, uBlur, uReach;
  uniform float uLit[REGIONS];       // 1: part of the chosen region
  uniform vec4 uVolley[3];           // age, direction, strength, only this region (-1 all)
  uniform float uThink;              // how busy the mind is
  vec3 settle(int id, Star s) {
    vec3 p = s.pos; float r = hash(float(id) + 3.1);
    if (uSim > 0.5) p += texelFetch(uOff, ivec2(id % WIDTH, id / WIDTH), 0).xyz;
    // never quite still
    p += 0.011 * vec3(sin(uTime * (0.5 + r) + r * 70.0), sin(uTime * (0.7 + r * 0.6) + r * 110.0), cos(uTime * (0.6 + r * 0.8) + r * 90.0));
    return p;
  }
`;
const HEAD = /* glsl */ `precision highp float; precision highp int; precision highp sampler2D;\n${BODY}\n${LOOK}`;

export const STAR_VERT = /* glsl */ `
  ${HEAD}
  uniform float uSize;
  out vec3 vColor; out float vPx;

  float field(vec3 p) { return sin(p.x + sin(p.y * 1.3)) * sin(p.y * 1.1 + sin(p.z * 1.7)) * sin(p.z + sin(p.x * 0.9)); }
  // signals along nerves and over the cortex: a steady one from the source, and the volleys
  float signal(float path, float region) {
    if (path < 0.0) return 0.0;
    float ph = mod(uTime * 46.0 - path, 170.0), p = exp(-ph * 0.16) * smoothstep(0.0, 1.5, ph) * 0.7;
    for (int i = 0; i < 3; i++) {
      vec4 v = uVolley[i];
      if (v.x < 0.0 || (v.w >= 0.0 && abs(v.w - region) > 0.5 )) continue;
      float front = v.y > 0.0 ? v.x * 150.0 : 190.0 - v.x * 150.0;
      p += exp(-pow((path - front) / 8.0, 2.0)) * v.z;
    }
    return p;
  }
  // light of one kind of matter: rgb and how large its stars are
  vec4 matter(float kind, float region, Star s, vec3 n, vec3 v, float r, vec3 tint) {
    float face = dot(n, v), front = smoothstep(-0.25, 0.3, face), rim = pow(1.0 - abs(face), 3.0);
    float key = max(dot(n, uKey), 0.0), open = s.open;
    vec4 o;
    if (kind < 0.5) { // brain: folds read through their own shade; thoughts pass over it in patches
      float fold = pow(open, 1.9), think = smoothstep(0.42, 0.85, field(s.pos * 0.95 + vec3(uTime * 0.21, -uTime * 0.13, uTime * 0.17)));
      float sig = signal(s.path * 3.0, region);
      float l = fold * (0.22 + 0.95 * key + 0.75 * rim) * mix(0.04, 1.0, front);
      l += fold * front * (think * (0.35 + 0.9 * uThink) + sig * 0.35) * (0.5 + r);
      o = vec4(mix(tint, vec3(1.0), think * 0.35) * l * 1.5, 1.0);
    }
    else if (kind < 1.5 || kind > 7.5) { // bone, and its ghost behind the nerves
      float shade = pow(open, 1.25), l = shade * (0.17 + 1.0 * key + 0.95 * rim) * mix(0.05, 1.0, front);
      o = kind > 7.5 ? vec4(tint * l * 0.16, 0.9) : vec4(tint * l * 1.75, 1.0);
    }
    else if (kind < 2.5) { // nerve
      float sig = signal(s.path, region);
      o = vec4(mix(tint, vec3(1.0), min(sig, 1.0) * 0.7) * (0.42 * s.open + 1.2 * sig), 0.85 + 0.45 * min(sig, 1.0));
    }
    else if (kind < 3.5) o = vec4(vec3(0.62, 0.72, 0.95) * open * (0.35 + 0.3 * sin(uTime * 0.6 + r * 50.0)), 0.8);
    else if (kind < 4.5) o = vec4(vec3(0.6, 0.72, 0.95) * open * 0.34, 0.9);
    else {
      float b = beatAt(s.path) * uBeatPower; // heart: an ember that brightens as it closes
      float l = pow(open, 1.5) * (0.24 + 0.95 * key + 0.85 * rim) * mix(0.05, 1.0, front);
      o = vec4(tint * l * (kind < 5.5 ? 1.1 + 0.85 * b : 1.45 + 1.1 * b), 1.0);
    }
    return o;
  }

  void main() {
    int id = gl_VertexID; Star s = star(id);
    float r = hash(float(id) + 7.7), warm = uSim > 0.5 ? texelFetch(uOff, ivec2(id % WIDTH, id / WIDTH), 0).w : 0.0;
    vec4 mv = modelViewMatrix * vec4(settle(id, s), 1.0);
    gl_Position = projectionMatrix * mv;
    float z = max(-mv.z, 0.01);
    vec3 n = normalize(mat3(modelViewMatrix) * s.n), v = normalize(-mv.xyz);
    int rg = int(s.region + 0.5);
    vec4 look = matter(s.kind, s.region, s, n, v, r, uTint[rg].rgb);
    if (s.m < 1.0) look = mix(matter(s.kindFrom, s.regionFrom, s, n, v, r, uTint[int(s.regionFrom + 0.5)].rgb), look, smoothstep(0.25, 0.75, s.m));
    if (uHeartB.w > 2.0) look.rgb *= 1.0 - uMorph * smoothstep(5.8, 9.4, abs(s.pos.y));   // cut vessels fade out
    bool body = s.kind < 2.5 || s.kind > 4.5;
    vec3 c = look.rgb;
    c *= 0.82 + 0.3 * sin(uTime * (0.8 + r * 1.7) + r * 90.0) * (0.4 + r);      // twinkle
    c += c * step(0.985, r) * 2.2;                                              // a few burn brighter
    if (body) c *= 1.0 + uTint[rg].w * 1.7;
    c += vec3(0.55, 0.74, 1.0) * warm * (body ? 0.42 : 0.16) * (0.35 + s.open);
    c = mix(c, vec3(0.62, 0.76, 1.0) * (0.12 + 0.3 * r), s.flight * 0.75);      // in flight all are stars
    if (uFocusOn > 0.0) c *= mix(1.0, body ? mix(0.13, 1.25, uLit[rg]) : 0.4, uFocusOn);
    c *= uDimAll * mix(1.0, 0.32, smoothstep(-uReach, uReach, z - uFocusDist));  // the far side recedes
    // size: a star's own, then out of focus it spreads and fades
    float px = uSize * look.w * (0.55 + r * 0.75 + step(0.985, r) * 0.7) * uPixel / z * (1.0 - 0.35 * s.flight);
    float coc = uBlur * abs(z - uFocusDist) / z * uPixel * 0.02;
    float full = px; px = px + coc; float a = (full * full) / (px * px);
    float least = 1.15; if (px < least) { a *= (px * px) / (least * least); px = least; }
    px = min(px, 90.0);
    vColor = c * a; vPx = px; gl_PointSize = px * 2.0;
    if (z < 0.35) vColor *= smoothstep(0.1, 0.35, z);
  }
`;
// small: a soft dot. Large: a hard core in a halo, with the cross a bright star makes in a lens.
export const STAR_FRAG = /* glsl */ `
  precision highp float;
  in vec3 vColor; in float vPx; out vec4 o;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q);
    if (d > 1.0) discard;
    float big = smoothstep(5.0, 18.0, vPx), soft = exp(-d * 5.0);
    float star = exp(-d * 60.0) * 2.2 + exp(-d * 9.0) * 0.32 + (exp(-abs(q.x) * 26.0) + exp(-abs(q.y) * 26.0)) * 0.22 * exp(-d * 4.0);
    o = vec4(vColor * mix(soft, star, big) * (1.0 - d), 1.0);
  }
`;

// --- stars that stand for something (messages), drawn over their particles -------------------------
export const MARK_VERT = /* glsl */ `
  ${HEAD}
  in float aSlot; in vec3 aColor; in vec3 aMark; // aMark: born (s), how lit, chosen
  uniform float uMarks;
  out vec3 vColor; out float vPx;
  void main() {
    int id = int(aSlot + 0.5); Star s = star(id);
    vec4 mv = modelViewMatrix * vec4(settle(id, s), 1.0); gl_Position = projectionMatrix * mv;
    float z = max(-mv.z, 0.01), age = uTime - aMark.x, born = exp(-age * 0.9) * step(0.0, age);
    vec3 n = normalize(mat3(modelViewMatrix) * s.n); float front = mix(0.25, 1.0, smoothstep(-0.3, 0.2, dot(n, normalize(-mv.xyz))));
    float tw = 0.75 + 0.25 * sin(uTime * 2.1 + hash(aSlot) * 60.0);
    float px = clamp(0.085 * uPixel / z, 2.6, 34.0) * (1.0 + born * 3.0 + aMark.z * (0.35 + 0.2 * sin(uTime * 3.0)));
    vColor = aColor * (0.7 * tw * aMark.y + born * 3.0 + aMark.z * 1.8) * front * uMarks * uDimAll * (1.0 - s.flight);
    vPx = max(px, 9.0); gl_PointSize = px * 2.0;
  }
`;
export const LINE_VERT = /* glsl */ `
  ${HEAD}
  in float aSlot; in float aEnd; out float vT;
  void main() { int id = int(aSlot + 0.5); Star s = star(id); gl_Position = projectionMatrix * modelViewMatrix * vec4(settle(id, s), 1.0); vT = aEnd; }
`;
export const LINE_FRAG = /* glsl */ `
  precision highp float; in float vT; out vec4 o; uniform float uLine, uTime;
  void main() { float run = exp(-pow((fract(vT - uTime * 0.35) - 0.5) * 7.0, 2.0)); o = vec4(vec3(0.6, 0.76, 1.0) * uLine * (0.5 + 1.6 * run), 1.0); }
`;

// --- behind everything: a breath of light round the figure, and far stars -------------------------
export const HAZE_FRAG = /* glsl */ `
  precision highp float; out vec4 o;
  uniform vec2 uRes, uCentre; uniform float uTime, uHaze, uRadius; uniform vec3 uHazeTint;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 p = (gl_FragCoord.xy - uCentre * uRes) / uRes.y;
    float d = length(p * vec2(1.25, 1.0)) / uRadius, t = uTime * 0.02;
    vec2 q = p * 2.6 + vec2(t, -t * 0.7); float f = n(q + n(q * 1.9 + t)) * 0.6 + n(q * 2.3 - t) * 0.4;
    float g = exp(-d * d * 1.9) * (0.35 + 0.95 * f);
    vec3 c = mix(uHazeTint, vec3(0.45, 0.6, 1.0), 0.3 + 0.4 * f) * g * 0.020 * uHaze;
    o = vec4(c + (h(gl_FragCoord.xy + fract(uTime)) - 0.5) / 900.0, 1.0);
  }
`;
export const SKY_VERT = /* glsl */ `
  precision highp float; in vec3 position; in float aRand; out vec3 vColor; out float vPx;
  uniform mat4 modelViewMatrix, projectionMatrix; uniform float uTime, uDimAll;
  void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    float r = aRand; vPx = 0.8 + 1.1 * r * r; gl_PointSize = vPx * 2.0;
    vColor = mix(vec3(1.0, 0.85, 0.7), vec3(0.65, 0.78, 1.0), fract(r * 7.3)) * (0.05 + 0.3 * r * r * r) * (0.7 + 0.3 * sin(uTime * (0.3 + r) + r * 80.0)) * (0.5 + 0.5 * uDimAll);
  }
`;
