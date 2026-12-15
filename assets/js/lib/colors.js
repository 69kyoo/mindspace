// Rooms and people get a level of light, not a hue: the forum is monochrome, and the only
// colour left is the cool white of the figure behind it.
const LEVELS = [0.5, 0.56, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92];
const COLOURS = LEVELS.map((l) => {
  const v = Math.round(l * 255);
  return `rgb(${v - 6} ${v - 2} ${Math.min(255, v + 6)})`;
});

export function colorFor(id) {
  let h = 2166136261;
  for (const ch of String(id)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return COLOURS[(h >>> 0) % COLOURS.length];
}
