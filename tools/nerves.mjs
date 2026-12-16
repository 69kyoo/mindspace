// The nervous system. The atlas has no peripheral nerves, so they are laid out here along the
// routes anatomy books give them, between landmarks of the atlas skeleton itself (cm, atlas
// axes turned to x = the figure's left, y = up, z = forward).

export function spline(ctrl, step = 0.5) {
  const P = (i) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))], out = [];
  for (let i = 0; i + 1 < ctrl.length; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]) / step));
    for (let s = 0; s < n; s++) {
      const t = s / n;
      out.push([0, 1, 2].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
        + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3)));
    }
  }
  out.push(ctrl.at(-1).slice(0, 3));
  return out;
}
const A = (x, y, z) => [x, z, -y]; // atlas (left, back, up) → (left, up, front)

/** @param lm { disks: [{level, centre, back}], ribs: {L: [[...path]], R}, fingers: {L, R}, toes: {L, R} } */
export function buildNerves(lm, rand) {
  const nerves = []; // { pts, start, region, r, main }
  const len = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]); return l; };
  const add = (pts, start, region, r, main = true) => { const n = { pts, start, region, r, main, len: len(pts) }; nerves.push(n); return n; };

  // the cord: down the canal just behind the discs, ending at L1–L2; then the cauda equina
  const canal = lm.disks.map((d) => [0, d.centre[1], d.back - 0.95]); // top → bottom
  const top = [A(0, -6.6, 151), A(0, -5.6, 148.5), A(0, -5.4, 146)];
  const iEnd = canal.findIndex((p) => p[1] < 103.5);
  const cord = add(spline([...top, ...canal.slice(0, iEnd + 1)]), 0, 'cord', 0.42);
  const along = (y) => { // cm from the brain at height y on the cord
    let l = 0;
    for (let i = 1; i < cord.pts.length; i++) { const a = cord.pts[i - 1], b = cord.pts[i]; if (b[1] < y) break; l += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
    return l;
  };
  const tail = cord.pts.at(-1);
  for (let k = -3; k <= 3; k++) {
    add(spline([tail, ...canal.slice(iEnd + 1).map((p, i) => [k * (0.12 + i * 0.05), p[1], p[2] + Math.abs(k) * 0.04]), A(k * 0.4, -3.2, 90), A(k * 0.35, -0.9, 84)]), cord.len, 'cord', 0.07);
  }

  // root: from the cord out through the foramen under each vertebra
  const root = (p, s, out = 2.1) => spline([[0, p[1] + 1.2, p[2]], [s * 0.9, p[1] + 0.5, p[2] + 0.1], [s * out, p[1] - 0.3, p[2] + 0.3]]);
  for (const s of [1, -1]) {
    const S = s > 0 ? 'L' : 'R', X = (x, y, z) => A(s * x, y, z);
    const join = (from, ctrl, region, r) => { // a nerve made of roots that meet a trunk
      const st = along(from[0][1]) + 2;
      const roots = from.map((p) => add([...root(p, s), ...spline([[s * 2.1, p[1] - 0.3, p[2] + 0.3], ctrl[0]]).slice(1)], along(p[1]), region, r * 0.6));
      return add(spline(ctrl), st + roots[0].len, region, r);
    };
    const C = (lv) => canal[lm.disks.findIndex((d) => d.level === lv)];
    // brachial plexus: C5–T1 → median, ulnar, radial
    const bp = [C('C4'), C('C5'), C('C6'), C('C7'), C('T1')].filter(Boolean);
    const median = join(bp, [X(6, -10, 134.8), X(9.5, -10.3, 132.6), X(13, -9.3, 128), X(16.5, -8.5, 118), X(19.4, -8, 108), X(21.6, -8.8, 103), X(23.2, -10.4, 94), X(24.8, -12, 84), X(25.6, -13.4, 79)], 'armNerves', 0.2);
    const from = (n, i, ctrl, region, r) => { const p = n.pts[i]; let l = 0; for (let k = 1; k <= i; k++) l += Math.hypot(...[0, 1, 2].map((j) => n.pts[k][j] - n.pts[k - 1][j])); return add(spline([p, ...ctrl]), n.start + l, region, r); };
    const at = (n, y) => { let b = 0; n.pts.forEach((p, i) => { if (Math.abs(p[1] - y) < Math.abs(n.pts[b][1] - y)) b = i; }); return b; };
    const ulnar = from(median, at(median, 129), [X(15.6, -7.2, 120), X(18.2, -5.8, 109), X(19.7, -5.2, 103.6), X(21, -8, 95), X(22.9, -11.2, 85), X(23.8, -13.4, 79)], 'armNerves', 0.16);
    const radial = from(median, at(median, 129.5), [X(15.5, -6.4, 124), X(18.3, -4.6, 117), X(21.8, -5.2, 111), X(23.4, -8, 104), X(25.6, -9.4, 94), X(27.4, -11.4, 84), X(27.8, -12.4, 80)], 'armNerves', 0.16);
    lm.fingers[S].forEach((tip, i) => { // thumb … little finger
      const src = i === 0 ? radial : i < 3 ? median : i === 3 ? median : ulnar, w = src.pts.at(-1);
      for (const side of [-0.45, 0.45]) from(src, src.pts.length - 1, [[w[0] + (tip[0] - w[0]) * 0.4 + side * 0.5, w[1] + (tip[1] - w[1]) * 0.4, w[2] + (tip[2] - w[2]) * 0.4 + 0.4], [tip[0] + side, tip[1], tip[2]]], 'armNerves', 0.07);
    });
    // intercostal nerves: one under every rib
    lm.ribs[S].forEach((rib, i) => {
      const p = C(`T${i + 1}`); if (!p || rib.length < 3) return;
      const r = root(p, s);
      add([...r, ...spline([r.at(-1), ...rib.map((q) => [q[0] * 0.985, q[1] - 0.75, q[2]])]).slice(1)], along(p[1]), 'trunkNerves', 0.09);
    });
    // lumbosacral plexus → femoral, sciatic → tibial + common fibular
    const femoral = join([C('L2'), C('L3'), C('L4')], [X(4, -9.6, 95), X(6.2, -12.8, 86), X(7, -14.2, 79), X(8, -14.4, 68), X(8, -14, 54), X(5.8, -12.4, 41), X(5, -12.2, 31), X(5, -11.6, 15), X(5.2, -11.4, 0), X(6.5, -14, -3)], 'legNerves', 0.15);
    from(femoral, at(femoral, 78), [X(10, -14.6, 70), X(12.6, -13.6, 58), X(12, -13.4, 45)], 'legNerves', 0.08);
    const sciatic = join([C('L4'), C('L5'), A(0, -2.4, 88)], [X(4.6, -2.2, 86), X(7.4, -3, 80), X(8.3, -4, 74), X(8.6, -4.8, 60), X(8.3, -4.8, 48), X(8, -4.6, 41), X(8.1, -5.2, 34), X(7.6, -5.6, 22), X(6.4, -5.8, 8), X(5.4, -7, 0), X(6.6, -9.6, -4.4)], 'legNerves', 0.26);
    const fibular = from(sciatic, at(sciatic, 47), [X(10.6, -4.8, 41), X(12.2, -6.4, 35.5), X(11.4, -9.4, 30), X(10.2, -10, 16), X(8.6, -11, 2), X(9.2, -13.4, -1.2)], 'legNerves', 0.13);
    lm.toes[S].forEach((tip) => {
      const a = sciatic.pts.at(-1), b = fibular.pts.at(-1);
      from(sciatic, sciatic.pts.length - 1, [[(a[0] + tip[0]) / 2, a[1] - 0.6, (a[2] + tip[2]) / 2], [tip[0], tip[1] - 0.3, tip[2]]], 'legNerves', 0.07);
      from(fibular, fibular.pts.length - 1, [[(b[0] + tip[0]) / 2, b[1] - 1.2, (b[2] + tip[2]) / 2], [tip[0], tip[1] + 0.4, tip[2]]], 'legNerves', 0.06);
    });
  }

  // fine branches: curling off the main nerves, away from the body's axis, each splitting again
  const mains = nerves.slice();
  const grow = (n, count, L, r, depth) => {
    for (let k = 0; k < count; k++) {
      const i = 2 + Math.floor(rand() * (n.pts.length - 4));
      if (!n.pts[i + 1]) continue;
      const p = n.pts[i], q = n.pts[i + 1];
      let d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; const l0 = Math.hypot(...d) || 1; d = d.map((v) => v / l0);
      const ax = n.region === 'armNerves' && Math.abs(p[0]) > 12 ? p[0] : n.region === 'legNerves' && p[1] < 82 ? Math.sign(p[0]) * 8.6 : 0;
      const o = [p[0] - ax + (rand() - 0.5) * 4, (rand() - 0.5) * 1.5, p[2] - 8 + (rand() - 0.5) * 7], ol = Math.hypot(...o) || 1;
      const turn = 0.9 + rand() * 0.9;
      d = d.map((v, j) => v + (o[j] / ol) * turn);
      const pts = [p.slice()], length = L * (0.45 + rand() * 0.9), ph = [rand() * 9, rand() * 9, rand() * 9];
      let l = Math.hypot(...d); d = d.map((v) => v / l);
      for (let s = 0; s < length; s += 0.4) {
        d = d.map((v, j) => v + 0.16 * Math.sin(s * 0.9 + ph[j]) + (j === 1 ? -0.035 : 0)); l = Math.hypot(...d); d = d.map((v) => v / l);
        const a = pts.at(-1); pts.push([a[0] + d[0] * 0.4, a[1] + d[1] * 0.4, a[2] + d[2] * 0.4]);
      }
      let st = n.start; for (let m = 1; m <= i; m++) st += Math.hypot(...[0, 1, 2].map((j) => n.pts[m][j] - n.pts[m - 1][j]));
      const b = add(pts, st, n.region, r, false);
      if (depth > 0) grow(b, 2, L * 0.55, r * 0.7, depth - 1);
    }
  };
  for (const n of mains) if (n.region !== 'cord' && n.r > 0.08) grow(n, Math.round(n.len / (n.region === 'trunkNerves' ? 9 : 3.2)), n.region === 'trunkNerves' ? 4 : 8, 0.04, 1);
  return nerves;
}
