// Pointer, wheel and pinch → the camera and whoever wants to know. One finger (or the mouse)
// turns, two move and pinch, the wheel comes closer to what lies under it.
/**
 * @param {{ free: (e: PointerEvent) => boolean, onClick?, onDouble?, onHover?, onGrab? }} o
 *   free(e): is this spot the figure's (and not the interface's)?
 */
export function attachInput(figure, canvas, { free, onClick, onDouble, onHover, onGrab }) {
  const down = new Map(), off = new AbortController(), opts = { signal: off.signal };
  let moved = 0, downAt = 0, lastClick = null, pinch = null, hoverAt = 0, hoverTimer = 0;
  const place = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const spread = () => { const [a, b] = [...down.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; };
  const grabbed = (on) => { document.body.classList.toggle('figure-grabbed', on); onGrab?.(on); };

  addEventListener('pointerdown', (e) => {
    if (!free(e) || (e.pointerType === 'mouse' && e.button === 1)) return;
    if (e.pointerType === 'touch' && !figure.exploring) { figure.movePointer(...place(e)); }
    down.set(e.pointerId, place(e));
    if (down.size === 1) { moved = 0; downAt = performance.now(); figure.camera.hold(); }
    if (down.size === 2) { pinch = spread(); moved = 99; }
  }, opts);
  // no text selection while turning the body
  addEventListener('mousedown', (e) => { if (down.size && e.target === canvas) e.preventDefault(); }, opts);
  addEventListener('selectstart', (e) => { if (down.size && moved > 4) e.preventDefault(); }, opts);

  addEventListener('pointermove', (e) => {
    const p = place(e), was = down.get(e.pointerId);
    if (e.pointerType !== 'touch' || down.size) figure.movePointer(...p);
    if (!was) {
      if (e.pointerType === 'touch' || !onHover) return;
      clearTimeout(hoverTimer);
      const ask = () => { hoverAt = performance.now(); onHover(free(e) ? p : null); };
      if (performance.now() - hoverAt > 80) ask(); else hoverTimer = setTimeout(ask, 80);
      return;
    }
    const dx = p[0] - was[0], dy = p[1] - was[1];
    down.set(e.pointerId, p);
    moved += Math.hypot(dx, dy);
    if (moved < 5) return;
    if (moved - Math.hypot(dx, dy) < 5) { grabbed(true); onHover?.(null); }
    if (down.size === 2) {
      const now = spread();
      if (figure.exploring) { figure.camera.zoom(pinch.d / Math.max(20, now.d), figure.pointAt(now.x, now.y)); figure.camera.pan(now.x - pinch.x, now.y - pinch.y); }
      pinch = now;
    } else if (figure.exploring && (e.buttons === 2 || e.shiftKey)) figure.camera.pan(dx, dy);
    else if (e.pointerType !== 'touch' || figure.exploring) figure.rotate(dx * 0.0055, dy * 0.0045);
    figure.redraw();
  }, opts);

  const up = (e) => {
    if (!down.delete(e.pointerId)) return;
    if (down.size) return;
    if (moved >= 5) grabbed(false);
    if (e.pointerType === 'touch') figure.movePointer(0, 0, false);
    if (e.type === 'pointercancel' || moved >= 5 || performance.now() - downAt > 600) return;
    const p = place(e), now = performance.now();
    if (lastClick && now - lastClick.at < 320 && Math.hypot(p[0] - lastClick.p[0], p[1] - lastClick.p[1]) < 24) { lastClick = null; onDouble?.(p); }
    else { lastClick = { at: now, p }; onClick?.(p); }
  };
  addEventListener('pointerup', up, opts); addEventListener('pointercancel', up, opts);
  addEventListener('blur', () => { down.clear(); document.body.classList.remove('figure-grabbed'); }, opts);
  document.documentElement.addEventListener('pointerleave', () => { figure.movePointer(0, 0, false); onHover?.(null); }, opts);
  canvas.addEventListener('contextmenu', (e) => figure.exploring && e.preventDefault(), opts);
  addEventListener('wheel', (e) => {
    if (!figure.exploring || !free(e)) return;
    e.preventDefault();
    const step = Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY));
    const p = place(e), star = step < 0 ? figure.starAt(...p, { radius: 40, quick: true }) : null;
    figure.camera.zoom(Math.exp(step * 0.0017), star?.pos ?? figure.pointAt(...p)); figure.redraw();
  }, { ...opts, passive: false });
  return () => off.abort();
}
