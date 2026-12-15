// Forum app shell: invite gate, or the chat (rooms rail · timeline · composer).
import { html } from 'htm/preact';
import { useEffect } from 'preact/hooks';
import { phase, currentRoom, drawerOpen, notice, threadParentId, unread, online, typingByRoom, dialog } from './state.js';
import { boot, typing } from './actions.js';
import { colorFor } from '../lib/colors.js';
import { InviteGate } from './components/InviteGate.js';
import { RoomList } from './components/RoomList.js';
import { MessageList } from './components/MessageList.js';
import { Composer } from './components/Composer.js';
import { ThreadPanel } from './components/ThreadPanel.js';
import { OnlineList, TypingLine } from './components/OnlineList.js';
import { ProfileDialog } from './components/ProfileDialog.js';
import { InvitesPanel } from './components/InvitesPanel.js';
import { AdminPanel } from './components/AdminPanel.js';

function Chat() {
  const room = currentRoom.value;
  const total = [...unread.value.values()].reduce((a, b) => a + b, 0);
  useEffect(() => { document.title = total ? `(${total}) mindspace` : 'mindspace'; }, [total]);
  return html`
    <div class=${`shell${drawerOpen.value ? ' drawer-open' : ''}${threadParentId.value ? ' has-thread' : ''}`}>
      <${RoomList}><${OnlineList} /></${RoomList}>
      <button type="button" class="scrim" aria-label="Szobalista bezárása" onClick=${() => { drawerOpen.value = false; }}></button>
      <main class="chat" style=${room ? `--room:${colorFor(room.id)}` : ''}>
        <header class="chat-head">
          <button type="button" class="menu-btn" aria-label="Szobák" aria-expanded=${drawerOpen.value}
            onClick=${() => { drawerOpen.value = !drawerOpen.value; }}>☰</button>
          <h1 class="chat-title" key=${room?.id ?? 'none'}>${room ? room.name : 'Nincs még szoba'}</h1>
          <span class="chat-head-meta"><i class="live-dot"></i>${online.value.length} bent</span>
        </header>
        ${notice.value && html`<p class="notice" role="status">${notice.value}</p>`}
        ${room
          ? html`
            <${MessageList} key=${room.id} roomId=${room.id} />
            <${TypingLine} names=${typingByRoom.value[room.id]} />
            <${Composer} key=${room.id} placeholder=${`Üzenet ide: ${room.name}`} onTyping=${typing} />`
          : html`<p class="timeline-empty">Hozz létre egy szobát a bal oldalon.</p>`}
      </main>
      <${ThreadPanel} />
      ${dialog.value === 'profile' && html`<${ProfileDialog} />`}
      ${dialog.value === 'invites' && html`<${InvitesPanel} />`}
      ${dialog.value === 'admin' && html`<${AdminPanel} />`}
    </div>`;
}

export function App() {
  useEffect(() => { boot(); }, []);
  if (phase.value === 'loading') return html`<p class="boot">Belépés a térbe…</p>`;
  if (phase.value === 'invite') return html`<${InviteGate} />`;
  if (phase.value === 'error') return html`<p class="boot error">${notice.value} <a href="">Újrapróbálom</a></p>`;
  return html`<${Chat} />`;
}
