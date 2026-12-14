// Login page entry: starts the brain background and fills the decorative legend.
import { PALETTE } from './lib/brainShape.js';

const REGION_NAMES = [
  'Ötletek', 'Viták', 'Kérdések', 'Projektek', 'Zene', 'Játékok',
  'Tanulás', 'Emlékek', 'Álmok', 'Képek', 'Linkek', 'Egyéb',
];

const fmt = new Intl.NumberFormat('hu-HU');

function showProgress(p) {
  const pct = Math.round(p * 100);
  document.getElementById('assemble-fill').style.width = `${pct}%`;
  document.getElementById('assemble-pct').textContent = `${pct}%`;
  if (p >= 1) {
    document.body.classList.remove('loading');
    setTimeout(() => document.getElementById('assemble').classList.add('done'), 500);
  }
}

function fillLegend(counts, total) {
  const rows = counts
    .map((n, i) => ({ n, i }))
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);
  const toCss = ([r, g, b]) => `rgb(${r * 255 | 0} ${g * 255 | 0} ${b * 255 | 0})`;
  document.getElementById('legend').innerHTML = rows
    .map((r) => `<li><i style="background:${toCss(PALETTE[r.i])}"></i>${REGION_NAMES[r.i]}<b>${fmt.format(r.n)}</b></li>`)
    .join('');
  document.getElementById('legend-total').textContent = fmt.format(total);
  document.getElementById('point-count').textContent = fmt.format(total);
}

async function boot() {
  const canvas = document.getElementById('brain');
  const disabled = new URLSearchParams(location.search).has('nowebgl');
  let brain = null;
  if (!disabled) {
    try {
      const { startBrain } = await import('./brain.js');
      brain = startBrain(canvas, { onProgress: showProgress });
    } catch (err) {
      console.warn('3D háttér nem indult el:', err);
    }
  }
  if (!brain) {
    document.body.classList.add('no-webgl');
    showProgress(1);
    return null;
  }
  fillLegend(brain.counts, brain.pointCount);
  return brain;
}

export const brainReady = boot();

import('./auth.js')
  .then(({ initAuth }) => initAuth({ brainReady }))
  .catch((err) => {
    console.error('A belépés modul nem töltődött be:', err);
    document.getElementById('auth-message').textContent =
      'Nem sikerült betölteni a belépést. Frissítsd az oldalt.';
  });

// Coming back with the browser's Back button (e.g. from the lobby or from Discord) can restore
// this page frozen mid-animation, with the panel hidden and buttons disabled. Start fresh instead.
addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
