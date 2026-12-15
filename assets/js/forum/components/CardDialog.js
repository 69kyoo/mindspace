// Someone's profile card, opened from a name, a portrait or the online list.
import { html } from 'htm/preact';
import { cardUserId, dialog, me } from '../state.js';
import { Modal } from './Modal.js';
import { ProfileCard, cardOf } from './ProfileCard.js';

export function CardDialog() {
  const id = cardUserId.value;
  const data = cardOf(id);
  const own = id === me.value?.id;
  return html`
    <${Modal} title=${`${data.profile.username} profilkártyája`} bare=${true} onClose=${() => { dialog.value = null; }}>
      <${ProfileCard} data=${data} onEdit=${own ? () => { dialog.value = 'profile'; } : null} />
    </${Modal}>`;
}
