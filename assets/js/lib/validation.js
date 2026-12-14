// Pure validators. Each returns null when valid, otherwise a Hungarian error message.

const USERNAME_CHARS = /^[\p{L}\p{N}_-]+$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateUsername(name) {
  const value = (name ?? '').trim();
  if ([...value].length < 3) return 'A felhasználónév legalább 3 karakter legyen.';
  if ([...value].length > 20) return 'A felhasználónév legfeljebb 20 karakter lehet.';
  if (!USERNAME_CHARS.test(value)) return 'Csak betűk, számok, _ és - használható.';
  return null;
}

export function validateEmail(email) {
  const value = (email ?? '').trim();
  if (!value) return 'Add meg az e-mail-címed.';
  if (!EMAIL.test(value)) return 'Ez nem tűnik érvényes e-mail-címnek.';
  return null;
}

export function validatePassword(pw) {
  if ((pw ?? '').length < 8) return 'A jelszó legalább 8 karakter legyen.';
  return null;
}
