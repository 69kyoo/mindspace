// Message timestamps in Budapest time, Hungarian style.
const TZ = 'Europe/Budapest';
const parts = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function local(date) {
  const p = Object.fromEntries(parts.formatToParts(date).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, y: p.year, mo: p.month, d: p.day, hm: `${p.hour}:${p.minute}` };
}

export function formatTime(iso, now = new Date()) {
  const t = local(new Date(iso));
  const today = local(now);
  if (t.day === today.day) return t.hm;
  const [y, m, d] = today.day.split('-').map(Number);
  const yesterday = new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
  if (t.day === yesterday) return `tegnap ${t.hm}`;
  return `${t.y}. ${t.mo}. ${t.d}. ${t.hm}`;
}

const MONTHS = ['január', 'február', 'március', 'április', 'május', 'június',
  'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];

export function sameDay(a, b) {
  return local(new Date(a)).day === local(new Date(b)).day;
}

// Separator above the first message of a day.
export function dayLabel(iso, now = new Date()) {
  const short = formatTime(iso, now);
  if (!short.includes(' ')) return 'ma';
  if (short.startsWith('tegnap')) return 'tegnap';
  const t = local(new Date(iso));
  return `${t.y}. ${MONTHS[Number(t.mo) - 1]} ${Number(t.d)}.`;
}
