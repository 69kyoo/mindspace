// Left rail: the main chat, what is pinned, who is in, the member list, codes (admins), you.
import { html } from 'htm/preact';
import { currentRoom, unread, isAdmin, me, profiles, dialog, pins } from '../state.js';
import { signOut, openCard, goTo } from '../actions.js';
import { replySnippet } from '../../lib/messageText.js';
import { Avatar } from './Avatar.js';
import { cardOf } from './ProfileCard.js';

function Pinned() {
  const list = pins.value;
  if (!list.length) return null;
  return html`
    <section class="rail-pins" aria-label="Kitűzött üzenetek">
      <h2 class="group-title">KITŰZVE <span>${list.length}</span></h2>
      <ul>${list.slice(0, 5).map((m) => html`
        <li key=${m.id}><button type="button" class="rail-pin" onClick=${() => goTo(m.id)}>
          <b>${cardOf(m.user_id).profile.username}</b><span>${replySnippet(m, 70)}</span>
        </button></li>`)}</ul>
    </section>`;
}

export function Sidebar({ children }) {
  const room = currentRoom.value;
  const n = room ? unread.value.get(room.id) ?? 0 : 0;
  const mine = me.value && (profiles.value.get(me.value.id) ?? me.value);
  return html`
    <nav class="rail" aria-label="Oldalsáv">
      <div class="rail-head"><span class="wordmark-small">mindspace</span></div>
      <div class="channel" aria-current="page">
        <i class="channel-glyph" aria-hidden="true"></i>
        <span class="channel-name">Fő chat</span>
        ${n > 0 && html`<span class="badge" aria-label=${`${n} olvasatlan`}>${n > 99 ? '99+' : n}</span>`}
      </div>
      <${Pinned} />
      <div class="rail-spacer"></div>
      ${children}
      ${mine && html`
        <div class="rail-links">
          <button type="button" class="rail-link" onClick=${() => { dialog.value = 'members'; }}>Tagok</button>
          ${isAdmin.value && html`<button type="button" class="rail-link" onClick=${() => { dialog.value = 'invites'; }}>Meghívók</button>`}
        </div>
        <div class="me-card">
          <button type="button" class="me-name-btn" title="Profilkártyám" onClick=${() => openCard(mine.id)}>
            <${Avatar} profile=${mine} size=${28} />
            <span class="me-name">${mine.username}</span>
          </button>
          <button type="button" class="linklike" onClick=${signOut}>Kilépés</button>
        </div>`}
    </nav>`;
}
