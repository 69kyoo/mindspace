import { html } from 'htm/preact';
import { online } from '../state.js';
import { openCard } from '../actions.js';
import { cardOf, FramedAvatar, NameTag } from './ProfileCard.js';
import { tintLight } from '../../lib/profileCard.js';

export function OnlineList() {
  const list = [...online.value].sort((a, b) => a.username.localeCompare(b.username, 'hu'));
  return html`
    <section class="online" aria-label="Kik vannak bent">
      <h2 class="group-title">BENT VAN <span>${list.length}</span></h2>
      <ul>
        ${list.map((u) => {
          const { profile, card } = cardOf(u.id);
          return html`
            <li key=${u.id}><button type="button" class="online-btn" onClick=${() => openCard(u.id)} style=${`--tint:${tintLight(card.tint)}`}>
              <${FramedAvatar} profile=${profile.username === 'ismeretlen' ? { ...profile, username: u.username } : profile} frame=${card.frame} size=${22} still=${true} />
              <${NameTag} name=${profile.username === 'ismeretlen' ? u.username : profile.username} style=${card.name} />
            </button></li>`;
        })}
      </ul>
    </section>`;
}

export function TypingLine({ names }) {
  if (!names?.length) return html`<p class="typing" aria-hidden="true"></p>`;
  const who = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} és ${names[1]}` : 'Többen';
  return html`<p class="typing" role="status"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${who} ír…</p>`;
}
