import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authErrorMessage } from '../assets/js/lib/authErrors.js';

test('known codes map to Hungarian', () => {
  assert.equal(authErrorMessage({ code: 'invalid_credentials' }), 'Hibás e-mail-cím vagy jelszó.');
  assert.equal(authErrorMessage({ code: 'user_already_exists' }), 'Ezzel az e-mail-címmel már regisztráltak.');
  assert.equal(authErrorMessage({ code: 'email_exists' }), 'Ezzel az e-mail-címmel már regisztráltak.');
  assert.equal(authErrorMessage({ code: 'username_taken' }), 'Ez a felhasználónév már foglalt.');
  assert.equal(authErrorMessage({ code: 'weak_password' }), 'Túl gyenge jelszó – legalább 8 karakter kell.');
  assert.equal(authErrorMessage({ code: 'over_request_rate_limit' }), 'Túl sok próbálkozás. Várj egy kicsit, és próbáld újra.');
});
test('network / unknown', () => {
  assert.equal(authErrorMessage({ message: 'Failed to fetch' }), 'Nincs kapcsolat a szerverrel. Ellenőrizd az internetet.');
  assert.equal(authErrorMessage({ code: 'whatever' }), 'Valami hiba történt. Próbáld újra.');
  assert.equal(authErrorMessage(null), 'Valami hiba történt. Próbáld újra.');
});

test('network errors from every browser map to the connection message', () => {
  const NET = 'Nincs kapcsolat a szerverrel. Ellenőrizd az internetet.';
  assert.equal(authErrorMessage({ message: 'Load failed' }), NET); // Safari
  assert.equal(authErrorMessage({ message: 'TypeError: Load failed' }), NET); // PostgREST via Safari
  assert.equal(authErrorMessage({ name: 'AuthRetryableFetchError', message: '{}' }), NET);
  assert.equal(authErrorMessage({ status: 0, message: '' }), NET);
});

test('forum codes map to Hungarian', () => {
  assert.equal(authErrorMessage({ code: 'invite_invalid' }), 'Ez a meghívókód érvénytelen vagy lejárt.');
  assert.equal(authErrorMessage({ code: 'banned' }), 'Ezt a fiókot kitiltották.');
  assert.equal(authErrorMessage({ code: 'already_member' }), 'Már tag vagy.');
  assert.equal(authErrorMessage({ code: 'too_many_invites' }), 'Túl sok aktív meghívód van. Vond vissza a régieket.');
  assert.equal(authErrorMessage({ code: 'username_invalid' }), 'A név 3–20 karakter: betű, szám, _ vagy -.');
  assert.equal(authErrorMessage({ code: 'avatar_invalid' }), 'Ez a profilkép nem használható.');
  assert.equal(authErrorMessage({ code: 'not_member' }), 'Ehhez meghívó kell.');
  assert.equal(authErrorMessage({ code: 'not_allowed' }), 'Ehhez nincs jogod.');
});

test('database exceptions carry our code in the message (PostgREST P0001)', () => {
  assert.equal(authErrorMessage({ code: 'P0001', message: 'invite_invalid' }), 'Ez a meghívókód érvénytelen vagy lejárt.');
  assert.equal(authErrorMessage({ code: 'P0001', message: 'something else' }), 'Valami hiba történt. Próbáld újra.');
});

test('room and message codes map to Hungarian', () => {
  assert.equal(authErrorMessage({ code: 'room_taken' }), 'Ilyen nevű szoba már van.');
  assert.equal(authErrorMessage({ code: 'room_invalid' }), 'A szoba neve 2–24 karakter: betű, szám, szóköz, _ vagy -.');
  assert.equal(authErrorMessage({ code: 'message_too_long' }), 'Az üzenet legfeljebb 4000 karakter lehet.');
});

test('image_invalid maps to Hungarian', () => {
  assert.equal(authErrorMessage({ code: 'image_invalid' }), 'Csak kép küldhető (PNG, JPG, GIF, WEBP), legfeljebb 5 MB.');
});

test('reply and profile card errors are explained', async () => {
  const { authErrorMessage } = await import('../assets/js/lib/authErrors.js');
  assert.match(authErrorMessage({ code: 'invalid_reply' }), /válasz/i);
  assert.match(authErrorMessage({ code: 'card_invalid' }), /kártya/i);
  assert.match(authErrorMessage({ code: 'bio_too_long' }), /160/);
});
