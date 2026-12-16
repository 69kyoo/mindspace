// Puts the figure on a page: the one place that decides whether this browser gets it at all.
// The page must work without it, so failing here is quiet and returns null.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export async function openStage(canvas, opts = {}) {
  if (!new URLSearchParams(location.search).has('nowebgl')) {
    try {
      const { createFigure } = await import('./engine.js');
      return await createFigure(canvas, { moving: !calm(), ...opts });
    } catch (err) {
      console.warn('A 3D alak nem indult el:', err);
    }
  }
  document.body.classList.add('no-webgl');
  return null;
}
