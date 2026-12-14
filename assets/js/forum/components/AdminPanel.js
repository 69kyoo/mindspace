import { html } from 'htm/preact';
import { useEffect, useState } from 'preact/hooks';
import { dialog, me } from '../state.js';
import { getApi } from '../actions.js';
import { Modal } from './Modal.js';
import { Avatar } from './Avatar.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { formatTime } from '../../lib/time.js';

export function AdminPanel() {
  const api = getApi();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const load = () => api.adminOverview().then(setRows).catch((err) => setError(authErrorMessage(err)));
  useEffect(() => { load(); }, []);

  async function kick(r) {
    if (!confirm(`Kitiltod ${r.username}-t? Kikerül a csoportból, a fel nem használt kódjai érvénytelenek lesznek, `
      + 'és amíg vissza nem engeded, nem tud újra csatlakozni. Az üzenetei megmaradnak.')) return;
    try { await api.kickMember(r.user_id); await load(); } catch (err) { setError(authErrorMessage(err)); }
  }
  async function unban(r) {
    if (!confirm(`Visszaengeded ${r.username}-t? Egy új meghívókóddal újra csatlakozhat.`)) return;
    try { await api.unbanMember(r.user_id); await load(); } catch (err) { setError(authErrorMessage(err)); }
  }

  return html`
    <${Modal} title="Tagok" wide onClose=${() => { dialog.value = null; }}>
      <p class="modal-lede">Ki hívta meg kit, és ki van kitiltva. Szobát törölni a szobalistában lehet.</p>
      ${error && html`<p class="message" role="alert">${error}</p>`}
      ${rows === null ? html`<p class="timeline-note">Betöltés…</p>` : html`
        <table class="table">
          <thead><tr><th>Tag</th><th>Meghívta</th><th>Csatlakozott</th><th>Állapot</th><th></th></tr></thead>
          <tbody>${rows.map((r) => html`
            <tr key=${r.user_id} class=${r.banned ? 'is-banned' : ''}>
              <td><span class="who"><${Avatar} profile=${{ id: r.user_id, username: r.username }} size=${22} />${r.username}</span></td>
              <td>${r.invited_by_name ?? '–'}</td>
              <td>${r.joined_at && !r.banned ? formatTime(r.joined_at) : '–'}</td>
              <td><span class=${`status ${r.banned ? 'revoked' : r.role === 'admin' ? 'admin' : 'active'}`}>
                ${r.banned ? 'kitiltva' : r.role === 'admin' ? 'admin' : 'tag'}</span></td>
              <td>${r.banned
                ? html`<button type="button" class="linklike" onClick=${() => unban(r)}>Visszaengedés</button>`
                : r.user_id !== me.value.id && r.role !== 'admin'
                  && html`<button type="button" class="linklike danger" onClick=${() => kick(r)}>Kitiltás</button>`}</td>
            </tr>`)}</tbody>
        </table>`}
    </${Modal}>`;
}
