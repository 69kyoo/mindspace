// Maps Supabase auth errors (and our own codes) to Hungarian messages.

const GENERIC = 'Valami hiba történt. Próbáld újra.';
const ALREADY = 'Ezzel az e-mail-címmel már regisztráltak.';

const BY_CODE = {
  invalid_credentials: 'Hibás e-mail-cím vagy jelszó.',
  user_already_exists: ALREADY,
  email_exists: ALREADY,
  username_taken: 'Ez a felhasználónév már foglalt.',
  weak_password: 'Túl gyenge jelszó – legalább 8 karakter kell.',
  same_password: 'Ez a mostani jelszavad. Adj meg egy másikat.',
  reauthentication_needed: 'Ehhez frissebb belépés kell. Lépj ki, lépj be újra, és próbáld meg még egyszer.',
  over_request_rate_limit: 'Túl sok próbálkozás. Várj egy kicsit, és próbáld újra.',
  invite_invalid: 'Ez a meghívókód érvénytelen vagy lejárt.',
  banned: 'Ezt a fiókot kitiltották.',
  already_member: 'Már tag vagy.',
  too_many_invites: 'Túl sok aktív meghívókód van. Vond vissza a régieket.',
  username_invalid: 'A név 3–20 karakter: betű, szám, _ vagy -.',
  avatar_invalid: 'Ez a profilkép nem használható.',
  invalid_reply: 'Erre az üzenetre itt nem lehet válaszolni.',
  card_invalid: 'Ez a kártyabeállítás nem érvényes.',
  bio_too_long: 'A bemutatkozás legfeljebb 160 karakter lehet.',
  not_member: 'Ehhez meghívó kell.',
  not_allowed: 'Ehhez nincs jogod.',
  message_empty: 'Üres üzenetet nem lehet küldeni.',
  image_invalid: 'Csak kép küldhető (PNG, JPG, GIF, WEBP), legfeljebb 5 MB.',
  message_too_long: 'Az üzenet legfeljebb 4000 karakter lehet.',
};

export function authErrorMessage(err) {
  if (!err) return GENERIC;
  if (err.code && BY_CODE[err.code]) return BY_CODE[err.code];
  // Our database functions raise their code as the message (PostgREST code P0001).
  if (err.code === 'P0001' && BY_CODE[err.message]) return BY_CODE[err.message];
  const isNetwork =
    err.name === 'AuthRetryableFetchError' ||
    err.status === 0 ||
    /failed to fetch|load failed|network/i.test(err.message ?? '');
  if (isNetwork) {
    return 'Nincs kapcsolat a szerverrel. Ellenőrizd az internetet.';
  }
  return GENERIC;
}
