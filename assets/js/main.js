// Login page: a living brain to play with while you type, and the way in. When the login
// succeeds the brain unfolds into the body behind the chat, on this same page, while the chat
// loads; nothing waits for the animation, and if anything goes wrong the chat's own page opens.
import { initAuth } from './auth.js';
import { lobbyUrl } from './supabaseClient.js';
import { openStage, calm } from './figure/stage.js';
import { attachInput } from './figure/input.js';
import { fullName } from './lib/anatomy.js';

const $ = (id) => document.getElementById(id);
const demo = new URLSearchParams(location.search).has('demo');
const fmt = new Intl.NumberFormat('hu-HU');
const LOBES = { // what the parts of a brain really do
  frontal: 'döntés, tervezés', parietal: 'tér és érintés', temporal: 'hangok, emlékek', occipital: 'látás',
  limbic: 'érzelmek', cerebellum: 'egyensúly', stem: 'légzés, szívverés',
};
let figure = null;

function showProgress(share) {
  const pct = `${Math.round(share * 100)}%`;
  $('assemble-fill').style.width = pct;
  $('assemble-pct').textContent = pct;
}

function place() {
  const panel = $('auth-panel').getBoundingClientRect(), small = innerWidth < 768;
  figure.setFree(small ? { l: 0, r: 0, t: 34, b: innerHeight - panel.top } : { l: panel.right, r: 0, t: 30, b: 10 });
}

// The legend names the real parts; touching either the list or the brain lights the same lobe.
function fillLegend() {
  const counts = figure.meta.counts.brain, rows = figure.meta.regions.filter((r) => LOBES[r.key]);
  $('legend').replaceChildren(...rows.map((r) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.dataset.key = r.key; b.title = r.latin;
    b.innerHTML = '<span></span><small></small>';
    b.firstChild.textContent = r.hu; b.lastChild.textContent = LOBES[r.key];
    const on = () => { mark(r.key); figure.focus(r.key); }, off = () => { mark(null); figure.focus(null); };
    b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off);
    b.addEventListener('focus', on); b.addEventListener('blur', off);
    b.addEventListener('click', () => { const at = figure.region(r.key); if (at) figure.wave(at.centre, { speed: 5, push: 24, warmth: 1.4 }); });
    li.append(b);
    return li;
  }));
  const stars = figure.stats.points;
  $('legend-total').textContent = `${fmt.format(Math.round(Object.keys(LOBES).reduce((s, k) => s + (counts[k] ?? 0), 0) * stars / figure.meta.total))} csillag`;
  document.querySelector('.legend').hidden = false;
}
function mark(key) {
  for (const b of $('legend').querySelectorAll('button')) b.classList.toggle('on', b.dataset.key === key);
}

let lobe = null;
function onHover(p) {
  const star = p && figure.starAt(...p, { quick: true, radius: 22 }), tip = $('star-label');
  if (star?.region !== lobe) { lobe = star?.region ?? null; mark(lobe); if (lobe) figure.flash(lobe, 0.55); }
  tip.hidden = !star;
  if (!star) return;
  tip.style.transform = `translate(${Math.round(p[0])}px, ${Math.round(p[1])}px)`;
  tip.classList.toggle('flip', p[0] > innerWidth - 260);
  tip.innerHTML = '<div><b></b><span></span></div>';
  tip.querySelector('b').textContent = fullName(star); tip.querySelector('span').textContent = star.latin;
}

async function boot() {
  const canvas = $('brain');
  figure = await openStage(canvas, { start: 'brain', intro: 3.2, onProgress: showProgress });
  document.body.classList.remove('loading');
  showProgress(1);
  $('assemble').classList.add('done');
  if (!figure) return null;
  window.mindspaceFigure = figure;
  $('point-count').textContent = `${fmt.format(figure.stats.points)} csillag`;
  fillLegend(); place();
  addEventListener('resize', () => document.body.classList.contains('chat-page') || place());
  detach = attachInput(figure, canvas, {
    free: (e) => e.target === canvas, onHover, onClick: (p) => figure.strike(figure.pointAt(...p)),
  });
  // everything the way in needs, fetched while the visitor types
  figure.formed.then(() => setTimeout(() => { figure?.preload('skeleton'); forumParts(); }, 600));
  return figure;
}
let detach = () => {};

let parts = null;
function forumParts() {
  parts ??= Promise.all([
    new Promise((ok, no) => {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'assets/css/chat.css', onload: ok, onerror: no });
      document.head.append(link);
    }),
    import('./forum.js'),
  ]);
  parts.catch(() => { parts = null; });
  return parts;
}
const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms, new Error('túl lassú')))]);

async function enter() {
  const target = lobbyUrl() + (demo ? '?demo' : '');
  document.body.classList.add('leaving');
  if (!figure || calm()) { location.assign(target); return; }
  try {
    figure.focus(null); figure.volley({ strength: 1.6 }); figure.flash(Object.keys(LOBES), 1); figure.excite(1);
    detach(); $('star-label').remove();
    figure.show('skeleton', { duration: 3, swirl: 1.1, speed: 1.5 }).catch(() => {});
    figure.setFree({ l: 0, t: 0, r: 0, b: 0 });
    const [, { openForum }] = await within(6000, forumParts());
    history.replaceState(null, '', target);
    document.body.className = 'chat-page';
    for (const el of document.querySelectorAll('.topbar, .assemble, .panel, .credit')) el.remove();
    await openForum({ figure });
  } catch (err) {
    console.warn('A fórum külön oldalon nyílik meg:', err);
    location.assign(target);
  }
}

const started = boot().catch((err) => console.warn('A 3D háttér nem indult el:', err));
initAuth({
  demo,
  onEnter: enter,
  onInput: () => { figure?.flash(['frontal', 'temporal', 'parietal'][Math.floor(Math.random() * 3)], 0.16); },
  onFail: () => { figure?.flash(['limbic', 'stem'], 1.2); figure?.volley({ strength: 0.6 }); },
});
export { started };

// Coming back with the browser's Back button can restore this page frozen mid-animation, with the
// panel hidden and buttons disabled. Start fresh instead.
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
