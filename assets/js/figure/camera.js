// The camera: orbits a point, follows its goals smoothly, and keeps the figure in the middle of
// whatever part of the window the interface leaves free. No DOM; the engine feeds it.
import * as THREE from 'three';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const FOV = 34;
const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

// how each structure likes to be seen: half its height and width, from where, and how deep it is
export const VIEWS = {
  skeleton: { h: 8.75, w: 3.3, yaw: 0.42, pitch: 0.03, y: 0, swing: 0.3, deep: 2 },
  nerves: { h: 8.75, w: 3.5, yaw: -0.3, pitch: 0.03, y: 0, swing: 0.3, deep: 2 },
  brain: { h: 5, w: 5.5, yaw: 1.15, pitch: 0.14, y: 0.35, swing: 0.35, deep: 4.2 },
  heart: { h: 7.4, w: 5.2, yaw: 0.2, pitch: 0.06, y: 0.5, swing: 0.28, deep: 4 },
};

export function createCamera() {
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 160);
  const cur = { yaw: 0.4, pitch: 0, dist: 34, tx: 0, ty: 0, tz: 0, offX: 0, offY: 0 };
  const goal = { ...cur };
  let home = { ...VIEWS.skeleton }, size = [1, 1], free = { l: 0, t: 0, r: 0, b: 0 }, spin = 0, drift = 0, rate = 3, fit = 34;

  function fitDist(v) {
    const [w, h] = size, fw = Math.max(80, w - free.l - free.r), fh = Math.max(80, h - free.t - free.b);
    return Math.max(v.h / (TAN * (fh / h) * 0.88), v.w / (TAN * (w / h) * (fw / w) * 0.86));
  }
  function aim() { // centre of the free area → shift of the picture
    const [w, h] = size;
    goal.offX = w / 2 - (free.l + (w - free.r)) / 2;
    goal.offY = h / 2 - (free.t + (h - free.b)) / 2;
  }
  const api = {
    cam, cur, goal,
    get fit() { return fit; },
    get deep() { return home.deep; },
    resize(w, h) { size = [w, h]; cam.aspect = w / h; const was = fit; fit = fitDist(home); goal.dist *= fit / was; aim(); },
    /** the window's margins taken by the interface, px */
    setFree(f, { keep = false } = {}) { free = f; const was = fit; fit = fitDist(home); if (!keep) goal.dist = fit; else goal.dist *= fit / was; aim(); },
    /** look at a structure as a whole */
    overview(name, { speed = 2.2 } = {}) {
      home = VIEWS[name] ?? VIEWS.skeleton; fit = fitDist(home); rate = speed; spin = 0;
      const turns = Math.round((goal.yaw - home.yaw) / (2 * Math.PI)) * 2 * Math.PI; // the short way round
      Object.assign(goal, { yaw: home.yaw + turns, pitch: home.pitch, dist: fit, tx: 0, ty: home.y, tz: 0 });
    },
    /** fly to a point; `from`: unit vector to look from, dist in world units */
    flyTo([x, y, z], dist, from = null, speed = 2.6) {
      rate = speed; spin = 0; Object.assign(goal, { tx: x, ty: y, tz: z, dist: clamp(dist, 0.7, fit * 1.5) });
      if (from) {
        let yaw = Math.atan2(from[0], from[2]); yaw += Math.round((cur.yaw - yaw) / (2 * Math.PI)) * 2 * Math.PI;
        goal.yaw = yaw; goal.pitch = clamp(Math.asin(clamp(from[1], -1, 1)), -1.1, 1.1);
      }
    },
    rotate(dx, dy) { rate = 9; goal.yaw -= dx; goal.pitch = clamp(goal.pitch + dy, -1.35, 1.35); spin = -dx; },
    hold() { spin = 0; },
    pan(dx, dy) { // px → along the picture's own axes
      const k = (2 * TAN * cur.dist) / size[1], m = cam.matrixWorld.elements;
      rate = 12;
      goal.tx += (-dx * m[0] + dy * m[4]) * k; goal.ty += (-dx * m[1] + dy * m[5]) * k; goal.tz += (-dx * m[2] + dy * m[6]) * k;
      const l = Math.hypot(goal.tx, goal.ty, goal.tz); if (l > 10) { goal.tx *= 10 / l; goal.ty *= 10 / l; goal.tz *= 10 / l; }
    },
    /** zoom by a factor, toward a world point (what lies under the pointer stays there) */
    zoom(f, at = null) {
      const next = clamp(goal.dist * f, 0.7, fit * 1.5), k = 1 - next / goal.dist; rate = 8; spin = 0;
      if (at && f < 1) { goal.tx += (at[0] - goal.tx) * k; goal.ty += (at[1] - goal.ty) * k; goal.tz += (at[2] - goal.tz) * k; }
      if (f > 1) { const back = clamp((next / fit - 0.45) / 0.55, 0, 1) * 0.25; goal.tx *= 1 - back; goal.ty += (home.y - goal.ty) * back; goal.tz *= 1 - back; }
      goal.dist = next;
    },
    jump() { Object.assign(cur, goal); },
    /** idle: how much the view wanders by itself; lean: pointer [-1,1]², shake */
    step(dt, { idle = 1, lean = [0, 0], shake = 0, time = 0, push = 0 } = {}) {
      goal.yaw += spin * Math.exp(-dt * 3); spin *= Math.exp(-dt * 4.5); if (Math.abs(spin) < 1e-5) spin = 0;
      const k = 1 - Math.exp(-dt * rate); rate += (3 - rate) * (1 - Math.exp(-dt * 0.8));
      for (const key of Object.keys(cur)) cur[key] += (goal[key] - cur[key]) * k;
      drift += dt * 0.13 * idle;
      const yaw = cur.yaw + Math.sin(drift) * home.swing * idle + lean[0] * -0.12 * idle;
      const pitch = cur.pitch + Math.sin(drift * 0.73) * 0.035 * idle + lean[1] * 0.04 * idle;
      const d = cur.dist * (1 + 0.012 * Math.sin(time * 0.21) * idle) + push, cp = Math.cos(pitch);
      const t = [cur.tx, cur.ty, cur.tz];
      cam.position.set(t[0] + Math.sin(yaw) * cp * d + Math.sin(time * 41) * shake * 0.12, t[1] + Math.sin(pitch) * d + Math.cos(time * 33) * shake * 0.12, t[2] + Math.cos(yaw) * cp * d);
      cam.up.set(0, 1, 0); cam.lookAt(t[0], t[1], t[2]);
      cam.setViewOffset(size[0], size[1], cur.offX, cur.offY, size[0], size[1]);
      cam.updateMatrixWorld();
    },
  };
  return api;
}
