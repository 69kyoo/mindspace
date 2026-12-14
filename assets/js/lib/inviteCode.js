// Invite codes: 8 characters from an alphabet without look-alikes (I, L, O, 0, 1),
// shown and stored as XXXX-XXXX. The server generates them from the same alphabet.
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const VALID = new RegExp(`^[${INVITE_ALPHABET}]{8}$`);

export function normalizeInviteCode(input) {
  const raw = String(input ?? '').toUpperCase().replace(/[\s-]/g, '');
  if (!VALID.test(raw)) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4)}`;
}
