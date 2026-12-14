import { html } from 'htm/preact';
import { online, profiles } from '../state.js';
import { colorFor } from '../../lib/colors.js';

export function OnlineList() {
  const list = [...online.value].sort((a, b) => a.username.localeCompare(b.username, 'hu'));
  return html`
    <section class="online" aria-label="Kik vannak bent">
      <h2 class="group-title">BENT VAN <span>${list.length}</span></h2>
      <ul>
        ${list.map((u) => html`
          <li key=${u.id}><i class="dot" style=${`--c:${colorFor(u.id)}`}></i>${profiles.value.get(u.id)?.username ?? u.username}</li>`)}
      </ul>
    </section>`;
}

export function TypingLine({ names }) {
  if (!names?.length) return html`<p class="typing" aria-hidden="true"></p>`;
  const who = names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} és ${names[1]}` : 'Többen';
  return html`<p class="typing" role="status"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${who} ír…</p>`;
}
