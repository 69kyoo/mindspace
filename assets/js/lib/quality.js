// How much of the figure a device gets, and when to ask it for less (or more). Pure.
// Every level draws a prefix of the same star clouds, so stepping never changes the shape.
export const LEVELS = [
  { name: 'ultra', points: 96000, pixelRatio: 2, bloom: 0.5 },
  { name: 'high', points: 96000, pixelRatio: 1.5, bloom: 0.5 },
  { name: 'medium', points: 64000, pixelRatio: 1.25, bloom: 0.5 },
  { name: 'low', points: 36000, pixelRatio: 1, bloom: 0.35 },
  { name: 'minimal', points: 22000, pixelRatio: 1, bloom: 0 },
];
export const BASE_POINTS = 36000; // what the .base files hold

/** Where a device starts. Phones never go above `low`'s points, so they skip the .full download. */
export function startLevel({ width, deviceMemory, cores, saveData = false, coarse = false }) {
  if (saveData) return 4;
  if (width < 768 || (coarse && width < 1100)) return 3;
  if ((deviceMemory !== undefined && deviceMemory <= 4) || (cores !== undefined && cores <= 4)) return 2;
  return 1;
}

/**
 * Watches the cost of frames and moves between levels: down after a clearly slow second, up only
 * after a long easy stretch, and never back up to a level that proved too slow.
 * @param {{ level: number, best?: number, budget?: number }} opts budget: ms a frame may cost
 */
export function createGovernor({ level, best = level, budget = 12 }) {
  let cur = level, ceiling = best, window = [], easy = 0;
  return {
    get level() { return cur; },
    /** @returns {number | null} the new level when it changes */
    frame(ms) {
      if (!(ms > 0) || ms > 250) return null; // a hidden tab or a hiccup says nothing about the device
      window.push(ms);
      if (window.length < 45) return null;
      const mid = window.sort((a, b) => a - b)[22];
      window = [];
      if (mid > budget && cur < LEVELS.length - 1) { cur++; ceiling = cur; easy = 0; return cur; }
      easy = mid < budget * 0.35 ? easy + 1 : 0;
      if (easy >= 8 && cur > ceiling) { cur--; easy = 0; return cur; }
      return null;
    },
  };
}
