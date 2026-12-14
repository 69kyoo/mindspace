import { html } from 'htm/preact';
import { useEffect, useState } from 'preact/hooks';
import { dialog, isAdmin } from '../state.js';
import { getApi } from '../actions.js';
import { Modal } from './Modal.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { formatTime } from '../../lib/time.js';
import { inviteStatus, shareText } from '../../lib/invites.js';

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

export function InvitesPanel() {
  const api = getApi();
  const [list, setList] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.myInvites().then(setList).catch((err) => setError(authErrorMessage(err)));
  useEffect(() => { load(); }, []);

  async function create() {
    setBusy(true);
    setError('');
    try {
      const code = await api.createInvite();
      setFresh(code);
      await load();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function doCopy(what, text) {
    if (await copy(text)) { setCopied(what); setTimeout(() => setCopied(''), 1800); }
  }

  async function revoke(code) {
    if (!confirm(`Visszavonod a ${code} kódot? Utána nem lehet vele belépni.`)) return;
    try { await api.revokeInvite(code); await load(); } catch (err) { setError(authErrorMessage(err)); }
  }

  return html`
    <${Modal} title="Meghívók" wide onClose=${() => { dialog.value = null; }}>
      <p class="modal-lede">Egy kód egy embert enged be, és 7 napig érvényes. Küldd el annak, akit hívnál.</p>
      <div class="invite-new">
        ${fresh
          ? html`
            <output class="code" aria-label="Új meghívókód">${fresh}</output>
            <button type="button" class="ghost" onClick=${() => doCopy('code', fresh)}>${copied === 'code' ? 'Másolva' : 'Kód másolása'}</button>
            <button type="button" class="ghost" onClick=${() => doCopy('text', shareText(fresh))}>${copied === 'text' ? 'Másolva' : 'Üzenet másolása'}</button>`
          : html`<button type="button" class="submit" disabled=${busy} onClick=${create}>${busy ? 'Készül…' : 'Új kód'}</button>`}
      </div>
      ${fresh && html`<p class="share-preview">${shareText(fresh)}</p>`}
      ${fresh && html`<button type="button" class="linklike" onClick=${() => setFresh(null)}>Még egy kód</button>`}
      ${error && html`<p class="message" role="alert">${error}</p>`}
      <h3 class="group-title">${isAdmin.value ? 'Összes kód' : 'Kódjaid'}</h3>
      ${list === null ? html`<p class="timeline-note">Betöltés…</p>`
        : !list.length ? html`<p class="timeline-note">Még nem készítettél kódot.</p>`
        : html`
          <table class="table">
            <thead><tr><th>Kód</th>${isAdmin.value && html`<th>Készítette</th>`}<th>Állapot</th><th>Lejár</th><th></th></tr></thead>
            <tbody>${list.map((i) => {
              const st = inviteStatus(i);
              return html`
                <tr key=${i.code}>
                  <td class="mono">${i.code}</td>
                  ${isAdmin.value && html`<td>${i.created_by_name ?? '–'}</td>`}
                  <td><span class=${`status ${st.key}`}>${st.label}</span></td>
                  <td>${st.key === 'active' ? formatTime(i.expires_at) : '–'}</td>
                  <td>${st.key === 'active' && html`<button type="button" class="linklike danger" onClick=${() => revoke(i.code)}>Visszavonás</button>`}</td>
                </tr>`;
            })}</tbody>
          </table>`}
    </${Modal}>`;
}
