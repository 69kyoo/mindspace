// Maps Supabase auth errors (and our own codes) to Hungarian messages.

const GENERIC = 'Valami hiba történt. Próbáld újra.';
const ALREADY = 'Ezzel az e-mail-címmel már regisztráltak.';

const BY_CODE = {
  invalid_credentials: 'Hibás e-mail-cím vagy jelszó.',
  user_already_exists: ALREADY,
  email_exists: ALREADY,
  username_taken: 'Ez a felhasználónév már foglalt.',
  weak_password: 'Túl gyenge jelszó – legalább 8 karakter kell.',
  over_request_rate_limit: 'Túl sok próbálkozás. Várj egy kicsit, és próbáld újra.',
};

export function authErrorMessage(err) {
  if (!err) return GENERIC;
  if (err.code && BY_CODE[err.code]) return BY_CODE[err.code];
  const isNetwork =
    err.name === 'AuthRetryableFetchError' ||
    err.status === 0 ||
    /failed to fetch|load failed|network/i.test(err.message ?? '');
  if (isNetwork) {
    return 'Nincs kapcsolat a szerverrel. Ellenőrizd az internetet.';
  }
  return GENERIC;
}
