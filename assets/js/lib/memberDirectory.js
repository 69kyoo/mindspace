// The member list (pure): who is in, who is online, who is banned (admins only see bans).
const ORDER = { all: (r) => !r.banned, online: (r) => !r.banned && r.online, admins: (r) => !r.banned && r.role === 'admin', banned: (r) => r.banned };

export function buildMembers({ stats, profiles, online = [], overview = null }) {
  const on = new Set(online.map((o) => o.id));
  const extra = new Map((overview ?? []).map((o) => [o.user_id, o]));
  const rows = [];
  for (const s of stats.values()) {
    if (extra.get(s.user_id)?.banned) continue;
    rows.push({
      id: s.user_id, username: profiles.get(s.user_id)?.username ?? extra.get(s.user_id)?.username ?? 'ismeretlen',
      role: s.role, joined_at: s.joined_at, messages: s.messages ?? 0, online: on.has(s.user_id), banned: false,
      invited_by_name: extra.get(s.user_id)?.invited_by_name ?? null,
    });
  }
  for (const o of overview ?? []) {
    if (!o.banned) continue;
    rows.push({ id: o.user_id, username: profiles.get(o.user_id)?.username ?? o.username, role: null, joined_at: null,
      messages: 0, online: false, banned: true, invited_by_name: o.invited_by_name ?? null });
  }
  const rank = (r) => (r.banned ? 3 : r.online ? 0 : r.role === 'admin' ? 1 : 2);
  return rows.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 && (a.role === 'admin') !== (b.role === 'admin')
    ? (a.role === 'admin' ? -1 : 1) : 0) || b.messages - a.messages || a.username.localeCompare(b.username, 'hu'));
}

export function filterMembers(rows, { filter = 'all', query = '' } = {}) {
  const q = query.trim().toLowerCase();
  const keep = ORDER[filter] ?? ORDER.all;
  return rows.filter((r) => keep(r) && (!q || r.username.toLowerCase().includes(q)));
}

export function memberCounts(rows) {
  return Object.fromEntries(Object.entries(ORDER).map(([k, f]) => [k, rows.filter(f).length]));
}
