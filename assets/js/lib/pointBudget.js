// How many brain points this device should render.
export function pointBudget({ width, deviceMemory, reducedMotion }) {
  let n = 26000;
  if (width < 768) n = 9000;
  else if (deviceMemory !== undefined && deviceMemory <= 4) n = 14000;
  return reducedMotion ? Math.round(n / 2) : n;
}
