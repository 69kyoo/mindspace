// Every message is a star of the body, always the same one: its id picks the place. Pure.
import { KIND } from './formationCodec.js';

/** Stars fit to stand for a message: on the surface of the bones, lit, and drawn on every device. */
export function starPlaces(cloud, limit = 20000) {
  const out = [];
  for (let i = 0; i < Math.min(limit, cloud.count); i++) if (cloud.kind[i] === KIND.bone && cloud.ao[i] > 0.62) out.push(i);
  return out;
}

const hash = (id) => {
  let h = 2166136261;
  for (const ch of String(id)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return h >>> 0;
};

/** @returns {Map<number, number>} message id → star, no two on the same one */
export function placeMessages(ids, places) {
  const out = new Map(), taken = new Set();
  if (!places.length) return out;
  for (const id of [...ids].sort((a, b) => a - b)) {
    if (out.size >= places.length) break;
    let k = hash(id) % places.length;
    while (taken.has(k)) k = (k + 1) % places.length;
    taken.add(k); out.set(id, places[k]);
  }
  return out;
}
