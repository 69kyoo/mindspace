// Signed in but not (yet) a member: the only thing to do is enter a code.
import { html } from 'htm/preact';
import { useState } from 'preact/hooks';
import { notice } from '../state.js';
import { redeem, signOut } from '../actions.js';
import { normalizeInviteCode } from '../../lib/inviteCode.js';
import { authErrorMessage } from '../../lib/authErrors.js';

export function InviteGate() {
  const [code, setCode] = useState('');
  const [error, setError] = useState(notice.value);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const n = normalizeInviteCode(code);
    if (!n) return setError('A meghívókód 8 karakter, pl. ABCD-EFGH.');
    setBusy(true);
    setError('');
    try {
      await redeem(n);
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(false);
    }
  }

  return html`
    <main class="gate">
      <form class="gate-card" onSubmit=${submit} novalidate>
        <div class="wordmark">mindspace</div>
        <h1>Add meg a meghívókódod</h1>
        <p class="gate-lede">Ez egy zárt baráti kör. A kódot attól kapod, aki meghívott.</p>
        <label class="field field-invite">
          <span>Meghívókód</span>
          <input value=${code} onInput=${(e) => setCode(e.currentTarget.value)} autocomplete="off"
            autocapitalize="characters" spellcheck="false" maxlength="11" placeholder="ABCD-EFGH"
            aria-invalid=${error ? 'true' : undefined} autofocus />
        </label>
        <button type="submit" class="submit" disabled=${busy}>${busy ? 'Ellenőrzés…' : 'Belépek'}</button>
        <p class="message" role="alert">${error}</p>
        <button type="button" class="linklike" onClick=${signOut}>Kijelentkezés</button>
      </form>
    </main>`;
}
