// Rooms and people take their colour from the brain's palette (white is kept for text).
import { PALETTE } from './brainShape.js';

const COLOURS = PALETTE.slice(0, -1).map(([r, g, b]) =>
  `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`);

export function colorFor(id) {
  let h = 2166136261;
  for (const ch of String(id)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return COLOURS[(h >>> 0) % COLOURS.length];
}
