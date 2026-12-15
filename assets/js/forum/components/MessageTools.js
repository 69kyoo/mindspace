// The small toolbar on a message: react, reply, pin (admins), edit, delete.
import { html } from 'htm/preact';
import { useState } from 'preact/hooks';
import { me, isAdmin } from '../state.js';
import { toggleReaction, startReply, remove, pin } from '../actions.js';
import { EMOJI } from '../../lib/reactions.js';
import { authErrorMessage } from '../../lib/authErrors.js';

export function MessageTools({ msg, onEdit }) {
  const [picking, setPicking] = useState(false);
  if (msg.deleted) return null;
  const mine = msg.user_id === me.value?.id;

  async function del() {
    if (!confirm('Törlöd ezt az üzenetet? Ha válaszoltak rá, a helyén „Az üzenetet törölték” marad.')) return;
    try { await remove(msg); } catch (err) { alert(authErrorMessage(err)); }
  }

  return html`
    <div class="tools" role="toolbar" aria-label="Üzenet műveletei">
      ${picking
        ? html`<div class="picker">${EMOJI.map((e) => html`
            <button type="button" key=${e} aria-label=${`Reakció: ${e}`}
              onClick=${() => { toggleReaction(msg.id, e); setPicking(false); }}>${e}</button>`)}</div>`
        : html`<button type="button" title="Reakció" aria-label="Reakció" onClick=${() => setPicking(true)}>☺</button>`}
      <button type="button" title="Válasz erre az üzenetre" onClick=${() => startReply(msg)}>Válasz</button>
      ${isAdmin.value && html`<button type="button" onClick=${() => pin(msg, !msg.pinned_at).catch((err) => alert(authErrorMessage(err)))}>
        ${msg.pinned_at ? 'Levétel' : 'Kitűzés'}</button>`}
      ${mine && html`<button type="button" onClick=${onEdit}>Szerkesztés</button>`}
      ${(mine || isAdmin.value) && html`<button type="button" class="danger" onClick=${del}>Törlés</button>`}
    </div>`;
}
