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
