import { html } from 'htm/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { me, dialog } from '../state.js';
import { saveProfile, signOut } from '../actions.js';
import { Avatar } from './Avatar.js';
import { Modal } from './Modal.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { validateUpload, IMAGE_TYPES } from '../../lib/upload.js';

export function ProfileDialog() {
  const mine = me.value;
  const [name, setName] = useState(mine.username);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [cleared, setCleared] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const picker = useRef(null);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function pick(f) {
    if (!f) return;
    const problem = validateUpload(f);
    if (problem) return setError(problem);
    setError('');
    setCleared(false);
    setFile(f);
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await saveProfile({ username: name.trim(), file, clearAvatar: cleared });
      setFile(null);
      setCleared(false);
      setSaved(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const shown = cleared ? { ...mine, avatar_url: null } : mine;
  return html`
    <${Modal} title="Profil" onClose=${() => { dialog.value = null; }}>
      <form class="profile-form" onSubmit=${submit}>
        <div class="profile-pic">
          ${preview ? html`<img class="avatar-img" src=${preview} alt="" style="width:72px;height:72px" />`
            : html`<${Avatar} profile=${shown} size=${72} />`}
          <div class="profile-pic-actions">
            <button type="button" class="ghost" onClick=${() => picker.current.click()}>Kép feltöltése</button>
            ${(file || (mine.avatar_url && !cleared)) && html`
              <button type="button" class="linklike" onClick=${() => { setFile(null); setCleared(true); }}>Kép törlése</button>`}
            <input ref=${picker} type="file" accept=${IMAGE_TYPES.join(',')} hidden
              onChange=${(e) => { pick(e.currentTarget.files[0]); e.currentTarget.value = ''; }} />
          </div>
        </div>
        <label class="field">
          <span>Név</span>
          <input value=${name} maxlength="20" autocomplete="nickname" required
            onInput=${(e) => { setName(e.currentTarget.value); setSaved(false); }} />
        </label>
        <p class="hint">3–20 karakter: betű, szám, _ vagy -. Ezt látják a többiek.</p>
        ${error && html`<p class="message" role="alert">${error}</p>`}
        ${saved && html`<p class="message ok" role="status">Elmentve.</p>`}
        <div class="modal-actions">
          <button type="button" class="linklike" onClick=${signOut}>Kijelentkezés</button>
          <button type="submit" class="submit" disabled=${busy}>${busy ? 'Mentés…' : 'Mentés'}</button>
        </div>
      </form>
    </${Modal}>`;
}
