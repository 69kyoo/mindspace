// What just happened in the community, for whoever wants to react to it. The actions announce,
// the figure (or anything else) listens; neither knows the other. Pure.
//   message  { msg, mine, mentionsMe }      reaction { row, mine, author }
//   pin      { msg }                        typing   { userId }
//   presence { joined: user[], left: user[], count }      status { ok }
export function createBus() {
  const listeners = new Map();
  return {
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) ?? []) {
        try { fn(detail); } catch (err) { console.error(`${type}:`, err); } // a listener's trouble is not the chat's
      }
    },
  };
}

/** Who came and who went between two presence lists. */
export function presenceChange(before, after) {
  const had = new Set(before.map((u) => u.id)), has = new Set(after.map((u) => u.id));
  return { joined: after.filter((u) => !had.has(u.id)), left: before.filter((u) => !has.has(u.id)), count: has.size };
}
