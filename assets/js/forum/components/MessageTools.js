// The small toolbar on a message: react, reply in thread, edit, delete.
import { html } from 'htm/preact';
import { useState } from 'preact/hooks';
import { me, isAdmin } from '../state.js';
import { toggleReaction, openThread, remove } from '../actions.js';
import { EMOJI } from '../../lib/reactions.js';
import { authErrorMessage } from '../../lib/authErrors.js';

export function MessageTools({ msg, canReply, onEdit }) {
  const [picking, setPicking] = useState(false);
  if (msg.deleted) return null;
  const mine = msg.user_id === me.value?.id;

  async function del() {
    const text = msg.parent_id == null
      ? 'Törlöd ezt az üzenetet? Ha válaszoltak rá, a helyén „Az üzenetet törölték” marad.'
      : 'Törlöd ezt a választ?';
    if (!confirm(text)) return;
    try { await remove(msg); } catch (err) { alert(authErrorMessage(err)); }
  }

  return html`
    <div class="tools" role="toolbar" aria-label="Üzenet műveletei">
      ${picking
        ? html`<div class="picker">${EMOJI.map((e) => html`
            <button type="button" key=${e} aria-label=${`Reakció: ${e}`}
              onClick=${() => { toggleReaction(msg.id, e); setPicking(false); }}>${e}</button>`)}</div>`
        : html`<button type="button" title="Reakció" aria-label="Reakció" onClick=${() => setPicking(true)}>☺</button>`}
      ${canReply && html`<button type="button" title="Válasz szálban" onClick=${() => openThread(msg.id)}>Válasz</button>`}
      ${mine && html`<button type="button" onClick=${onEdit}>Szerkesztés</button>`}
      ${(mine || isAdmin.value) && html`<button type="button" class="danger" onClick=${del}>Törlés</button>`}
    </div>`;
}
