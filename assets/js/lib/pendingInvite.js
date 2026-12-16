// Keeps an invite code from registration until the forum redeems it (or the next visit).
const KEY = 'mindspace.pendingInvite';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export function savePendingInvite(storage, code) {
  try { storage.setItem(KEY, JSON.stringify({ code, at: Date.now() })); } catch { /* private mode */ }
}

export function takePendingInvite(storage) {
  try {
    const raw = storage.getItem(KEY);
    storage.removeItem(KEY);
    const { code, at } = JSON.parse(raw);
    return typeof code === 'string' && Date.now() - at < MAX_AGE ? code : null;
  } catch {
    return null;
  }
}
