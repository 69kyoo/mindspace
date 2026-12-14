// Message lists are always sorted by id ascending; ids are unique.
export function mergeMessage(list, msg) {
  const out = list.filter((m) => m.id !== msg.id);
  let i = out.length;
  while (i > 0 && out[i - 1].id > msg.id) i--;
  out.splice(i, 0, msg);
  return out;
}

export function removeMessage(list, id) {
  return list.filter((m) => m.id !== id);
}

export function replyCounts(list) {
  const counts = new Map();
  for (const m of list) if (m.parent_id != null) counts.set(m.parent_id, (counts.get(m.parent_id) ?? 0) + 1);
  return counts;
}

// After a reconnect: the newest page either overlaps what we have (merge) or not — then messages were
// missed in between, so the fresh page replaces the list and older ones load again on scroll-up.
export function resyncLatest(cur, latest) {
  if (!latest.length) return { list: cur, gap: false };
  if (!cur.length || latest[0].id <= cur.at(-1).id) {
    return { list: latest.reduce(mergeMessage, cur), gap: false };
  }
  return { list: latest, gap: true };
}
