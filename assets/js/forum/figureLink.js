// Joins the community to the figure behind it. One way in: the bus says what happened, the state
// says what there is, and here that becomes light, waves and stars. The chat never waits for any
// of it, and without WebGL this file simply has nothing to do.
import { signal, effect } from '@preact/signals';
import * as S from './state.js';
import { bus, goTo, openCard, openSearch } from './actions.js';
import { starPlaces, placeMessages } from '../lib/messageStars.js';
import { REGIONS, fullName, regionOf } from '../lib/anatomy.js';
import { tintLight } from '../lib/profileCard.js';
import { replySnippet } from '../lib/messageText.js';
import { attachInput } from '../figure/input.js';
import { cardOf } from './components/ProfileCard.js';

export const hasFigure = signal(false);
export const explore = signal({ on: false, structure: 'skeleton', region: null, star: null }); // star: { slot, name, latin, regionName, side, message? }
export const hover = signal(null);   // { x, y, title, note }
export const log = signal([]);       // what happened since the page opened, newest first

let figure = null, places = [], slots = new Map(), marks = [];
const born = new Map();              // message id → when it arrived (only those that came live)
const BRAIN = ['frontal', 'parietal', 'temporal', 'occipital'], HEART = ['ventricles', 'atria'];

const nameOf = (id) => cardOf(id).profile.username;
const note = (text, act) => { log.value = [{ text, act }, ...log.value].slice(0, 30); };
const tintOf = (userId) => tintLight(cardOf(userId).card.tint).split(/[\s,]+/).map((v) => Number(v) / 255);
const allMessages = () => S.messagesByRoom.value[S.currentRoomId.value] ?? [];
const messageAt = (slot) => marks.find((m) => m.slot === slot)?.msg ?? null;

// --- what happens, as light ------------------------------------------------------------------------
bus.on('message', ({ msg, mine, mentionsMe }) => {
  note(`${nameOf(msg.user_id)} írt${mentionsMe ? ' neked' : ''}`, { type: 'goTo', id: msg.id });
  born.set(msg.id, performance.now());
  if (!figure) return;
  if (mine) { figure.flash('hands', 0.9); figure.volley({ dir: -1, strength: 1 }); } // written by hand, sent to the mind
  else { figure.flash(BRAIN, 0.5); figure.volley({ dir: 1, strength: 1 }); figure.excite(0.25); }
  if (mentionsMe) { figure.flash([...HEART, 'ribs'], 1.4); figure.excite(0.6); const r = figure.region('ventricles'); if (r) figure.wave(r.centre, { speed: 7, push: 22, warmth: 1.2 }); }
  setTimeout(() => { const slot = slots.get(msg.id); if (slot != null && !figure.busy) figure.wave(figure.starInfo(slot).pos, { speed: 4, width: 0.6, push: 12, warmth: 1.1 }); }, 60);
});
bus.on('reaction', ({ row, mine }) => {
  note(`${nameOf(row.user_id)} reagált: ${row.emoji}`, { type: 'goTo', id: row.message_id });
  if (!figure) return;
  figure.excite(0.3); figure.flash(HEART, mine ? 0.8 : 1.1);
  const slot = slots.get(row.message_id);
  if (slot != null && !figure.busy) figure.wave(figure.starInfo(slot).pos, { speed: 3, width: 0.5, push: 8, warmth: 1 });
});
bus.on('pin', ({ msg }) => { note('Új kitűzött üzenet', { type: 'goTo', id: msg.id }); figure?.flash(['spine', 'neck', 'cord'], 1.5); });
bus.on('typing', () => figure?.flash(['frontal', 'temporal', 'jaw'], 0.35));
bus.on('presence', ({ joined, left }) => {
  for (const u of joined) note(`${u.username} megérkezett`, { type: 'card', id: u.id });
  for (const u of left) note(`${u.username} elment`);
  if (joined.length) figure?.wave([0, -8.6, 0.4], { speed: 8, width: 1.4, push: 14, warmth: 0.9 }); // rises from the ground
});
bus.on('status', ({ ok }) => { figure?.setDim(ok ? dimNow() : 0.28); });

// --- where the figure stands ----------------------------------------------------------------------
const wide = () => innerWidth >= 1180, small = () => innerWidth < 768;
const dimNow = () => (explore.value.on || S.phase.value !== 'chat' || wide() ? 1 : small() ? 0.4 : 0.5);
function layout({ keep = false } = {}) {
  if (!figure) return;
  let f = { l: 0, t: 0, r: 0, b: 0 };
  if (explore.value.on) f = small() ? { l: 0, t: 116, r: 0, b: explore.value.region || explore.value.star ? innerHeight * 0.37 : 96 } : { l: 250, t: 84, r: innerWidth > 1000 ? 320 : 0, b: 56 };
  else if (S.phase.value === 'chat') f = wide() ? { l: Math.min(264 + 800, innerWidth - 300), t: 20, r: 0, b: 10 } : { l: small() ? 0 : 264, t: 40, r: 0, b: 0 };
  figure.setFree(f, { keep });
  figure.setDim(dimNow());
}

// --- exploring --------------------------------------------------------------------------------------
export function enterExplore({ region = null, structure = figure?.structure ?? 'skeleton', star = null } = {}) {
  if (!figure) return;
  S.drawerOpen.value = false; hover.value = null;
  explore.value = { on: true, structure, region: null, star: null };
  figure.explore(true); layout(); figure.camera.overview(structure);
  if (figure.wanted !== structure) figure.show(structure);
  if (star) selectStar(star); else if (region) selectRegion(region);
}
export function leaveExplore() {
  if (!explore.value.on) return;
  explore.value = { on: false, structure: 'skeleton', region: null, star: null };
  hover.value = null;
  figure.explore(false); chosen = null; drawMarks();
  figure.show('skeleton'); layout();
}
export function openStructure(id) {
  explore.value = { on: true, structure: id, region: null, star: null };
  clearLook(); figure.show(id); figure.camera.overview(id);
}
let chosen = null;
function clearLook() { layout({ keep: true }); chosen = null; figure.focus(null); figure.setLine(null); drawMarks(); }
export function overview() {
  explore.value = { ...explore.value, region: null, star: null };
  clearLook(); figure.camera.overview(explore.value.structure);
}
export function selectRegion(id) {
  const r = REGIONS[explore.value.structure].find((x) => x.id === id);
  if (!r) return;
  if (explore.value.region === id && !explore.value.star) { overview(); return; }
  explore.value = { ...explore.value, region: id, star: null };
  clearLook(); figure.focus(r.keys); figure.flash(r.keys, 0.6);
  const at = r.keys.map((k) => figure.region(k)).filter(Boolean);
  if (!at.length || figure.busy) return;
  const n = at.reduce((s, a) => s + a.points, 0), c = [0, 1, 2].map((k) => at.reduce((s, a) => s + a.centre[k] * a.points, 0) / n);
  const radius = Math.max(...at.map((a) => a.radius + Math.hypot(...a.centre.map((v, k) => v - c[k]))));
  const l = r.from && Math.hypot(...r.from);
  figure.camera.flyTo(c, Math.min(figure.camera.fit, Math.max(3, radius * 4.1)), r.from?.map((v) => v / l) ?? null, 2.2);
  figure.wave(c, { speed: 5, width: 0.9, push: 10, warmth: 0.9 });
}
/** A star was chosen: it flares, its neighbours answer, and the camera comes closer. */
export function selectStar(info, { near = false } = {}) {
  const msg = messageAt(info.slot), region = regionOf(explore.value.structure, info.region);
  explore.value = { ...explore.value, star: { ...info, message: msg }, region: region?.id ?? null };
  layout({ keep: true }); figure.focus(null); chosen = info.slot; drawMarks();
  figure.wave(info.pos, { speed: 2.6, width: 0.35, push: 7, warmth: 1.3 });
  if (msg) constellation(msg);
  else figure.setLine(figure.neighbours(info.slot, 6).flatMap((n) => [info.slot, n]));
  const d = figure.camera.goal.dist, want = msg ? 13 : 5.5; // a message is seen with its constellation
  if (near) figure.camera.flyTo(info.pos, Math.max(1.4, d * 0.45));
  else figure.camera.flyTo(info.pos, Math.min(d, want));
}
/** The stars of one author, joined in the order they were written. */
function constellation(msg) {
  const own = marks.filter((m) => m.msg.user_id === msg.user_id).sort((a, b) => a.msg.id - b.msg.id), i = own.findIndex((m) => m.msg.id === msg.id);
  figure.setLine(own.slice(Math.max(0, i - 8), i + 9).map((m) => m.slot));
}
export async function act(a) {
  if (a.type === 'structure') return openStructure(a.id);
  if (a.type === 'card') return openCard(a.id);
  if (a.type === 'dialog') { S.dialog.value = a.name; return; }
  leaveExplore();
  if (a.type === 'search') openSearch(a.query);
  if (a.type === 'goTo') { await new Promise((r) => setTimeout(r, 120)); if (!(await goTo(a.id))) S.notice.value = 'Ez az üzenet már nincs meg.'; }
}

// --- messages are stars -------------------------------------------------------------------------------
function drawMarks() {
  if (!figure || !places.length) return;
  const now = performance.now(), list = allMessages().filter((m) => !m.deleted).slice(-400);
  slots = placeMessages(list.map((m) => m.id), places);
  marks = list.map((msg) => ({ msg, slot: slots.get(msg.id) })).filter((m) => m.slot != null);
  const newest = marks.length;
  const out = marks.map((m, i) => ({
    slot: m.slot, color: tintOf(m.msg.user_id), lit: 0.45 + 0.75 * ((i + 1) / newest) ** 3, // the latest shine brightest
    born: born.has(m.msg.id) ? (now - born.get(m.msg.id)) / 1000 : undefined, chosen: m.slot === chosen,
  }));
  if (chosen != null && !out.some((m) => m.slot === chosen)) out.push({ slot: chosen, color: [0.85, 0.93, 1], lit: 1, chosen: true });
  figure.setMarks(out);
}
function markAt([x, y], radius) {
  if (figure.busy) return null;
  let best = null, bestD = radius;
  for (const m of marks) {
    const p = figure.onScreen(m.slot), d = Math.hypot(p.x - x, p.y - y);
    if (p.visible && d < bestD) { best = m; bestD = d; }
  }
  return best;
}

// --- the pointer ------------------------------------------------------------------------------------------
// Beside the chat the empty part of the page belongs to the figure; while exploring, all of it.
const EMPTY = '#brain, #app, .shell, .chat, .timeline, .explorer';
function free(e) {
  if (!(e.target instanceof Element) || !e.target.matches(EMPTY) || S.phase.value !== 'chat') return false;
  if (explore.value.on) return true;
  return wide() && !S.dialog.value && e.clientX > Math.min(264 + 800, innerWidth - 300) && e.clientX < innerWidth - 14;
}
let hoverRegion = null;
function onHover(p) {
  if (!p) { hover.value = null; hoverRegion = null; document.body.classList.remove('figure-star'); return; }
  const m = markAt(p, 13);
  document.body.classList.toggle('figure-star', !!m);
  if (m) { hover.value = { x: p[0], y: p[1], title: nameOf(m.msg.user_id), note: replySnippet(m.msg, 80) }; return; }
  const s = figure.starAt(...p, { quick: true, radius: 18 });
  if (s?.region !== hoverRegion) { hoverRegion = s?.region ?? null; if (s && explore.value.on) figure.flash(s.region, 0.35); }
  const r = s && regionOf(figure.structure, s.region);
  hover.value = s && explore.value.on ? { x: p[0], y: p[1], title: fullName(s), note: s.latin || r?.hu } : null;
}

function onClick(p) {
  const m = markAt(p, 15);
  if (!explore.value.on) {
    if (m) goTo(m.msg.id); else figure.strike(figure.pointAt(...p), 0.8);
    return;
  }
  // with a region lit, its own stars come first; those behind show through the gaps
  const keys = REGIONS[explore.value.structure].find((r) => r.id === explore.value.region)?.keys;
  const star = m ? figure.starInfo(m.slot)
    : (keys && figure.starAt(...p, { radius: 22, within: keys })) || figure.starAt(...p, { radius: 22 });
  if (star) selectStar(star); else overview();
}
function onDouble(p) {
  const star = figure.starAt(...p, { radius: 40 });
  if (!explore.value.on) enterExplore({ structure: figure.structure, region: star && regionOf(figure.structure, star.region)?.id });
  else if (star) selectStar(star, { near: true });
}

// --- start ---------------------------------------------------------------------------------------------------
export async function connectFigure(f) {
  if (!f) return;
  figure = f;
  hasFigure.value = true;
  attachInput(f, document.getElementById('brain'), { free, onClick, onDouble, onHover });
  addEventListener('resize', () => layout({ keep: explore.value.on }));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && explore.value.on && !S.dialog.value) (explore.value.star || explore.value.region ? overview : leaveExplore)(); });
  effect(() => { S.phase.value; layout(); });
  effect(() => { f.setBeat(48 + Math.min(48, S.online.value.length * 5)); }); // more people, a livelier heart
  effect(() => { const busy = Object.values(S.typingByRoom.value).some((l) => l.length); f.setThink(busy ? 0.95 : 0.35); });
  // what the chat is doing decides which part of the body it shows
  let timer = 0;
  effect(() => {
    const want = S.search.value.open ? 'brain' : S.dialog.value === 'members' ? 'heart' : S.dialog.value === 'invites' ? 'nerves' : 'skeleton';
    if (explore.value.on || S.phase.value !== 'chat') return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (!explore.value.on) f.show(want, { duration: 2 }).catch(() => {}); }, 160);
  });
  const { cloud } = await f.preload('skeleton');
  places = starPlaces(cloud);
  effect(() => { S.messagesByRoom.value; S.profiles.value; S.currentRoomId.value; drawMarks(); });
}
/** for tests in the browser console */
export const debug = { get figure() { return figure; }, get marks() { return marks; } };
