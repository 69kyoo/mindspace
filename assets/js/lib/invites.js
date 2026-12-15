// Invite list helpers (pure).
const SITE = 'https://mindspace.richardatkari.hu';

export const shareText = (code) => `Gyere be a mindspace-be: ${SITE} – kód: ${code}`;

// A used code stays "used" even after its expiry date; revoked beats expired. New codes have no
// end date (expires_at null): they work until used or revoked.
export function inviteStatus(i, now = new Date()) {
  if (i.used_by_name || i.used_at) return { key: 'used', label: `felhasználva: ${i.used_by_name ?? 'törölt fiók'}` };
  if (i.revoked_at) return { key: 'revoked', label: 'visszavonva' };
  if (i.expires_at && new Date(i.expires_at) <= now) return { key: 'expired', label: 'lejárt' };
  return { key: 'active', label: 'aktív' };
}
