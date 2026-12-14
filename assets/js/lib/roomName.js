// Room names: 2–24 characters of letters, digits, space, _ and -.
export function validateRoomName(name) {
  const n = String(name ?? '').trim();
  if (n.length < 2 || n.length > 24) return 'A szoba neve 2–24 karakter legyen.';
  if (!/^[\p{L}\p{N} _-]+$/u.test(n)) return 'Csak betűk, számok, szóköz, _ és - használható.';
  return null;
}
