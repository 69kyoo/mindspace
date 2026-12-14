// Forum app shell: invite gate, or the chat (rooms rail · timeline · composer).
import { html } from 'htm/preact';
import { useEffect } from 'preact/hooks';
import { phase, currentRoom, drawerOpen, notice, threadParentId } from './state.js';
import { boot } from './actions.js';
import { colorFor } from '../lib/colors.js';
import { InviteGate } from './components/InviteGate.js';
import { RoomList } from './components/RoomList.js';
import { MessageList } from './components/MessageList.js';
import { Composer } from './components/Composer.js';
import { ThreadPanel } from './components/ThreadPanel.js';

function Chat() {
  const room = currentRoom.value;
  return html`
    <div class=${`shell${drawerOpen.value ? ' drawer-open' : ''}${threadParentId.value ? ' has-thread' : ''}`}>
      <${RoomList} />
      <button type="button" class="scrim" aria-label="Szobalista bezárása" onClick=${() => { drawerOpen.value = false; }}></button>
      <main class="chat" style=${room ? `--room:${colorFor(room.id)}` : ''}>
        <header class="chat-head">
          <button type="button" class="menu-btn" aria-label="Szobák" aria-expanded=${drawerOpen.value}
            onClick=${() => { drawerOpen.value = !drawerOpen.value; }}>☰</button>
          <h1 class="chat-title">${room ? room.name : 'Nincs még szoba'}</h1>
        </header>
        ${notice.value && html`<p class="notice" role="status">${notice.value}</p>`}
        ${room
          ? html`
            <${MessageList} roomId=${room.id} />
            <${Composer} key=${room.id} placeholder=${`Üzenet ide: ${room.name}`} />`
          : html`<p class="timeline-empty">Hozz létre egy szobát a bal oldalon.</p>`}
      </main>
      <${ThreadPanel} />
    </div>`;
}

export function App() {
  useEffect(() => { boot(); }, []);
  if (phase.value === 'loading') return html`<p class="boot">Belépés a térbe…</p>`;
  if (phase.value === 'invite') return html`<${InviteGate} />`;
  if (phase.value === 'error') return html`<p class="boot error">${notice.value} <a href="">Újrapróbálom</a></p>`;
  return html`<${Chat} />`;
}
