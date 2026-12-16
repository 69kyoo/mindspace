// Forum app shell: invite gate, or the main chat (rail · timeline · composer).
import { html } from 'htm/preact';
import { useEffect, useState } from 'preact/hooks';
import { phase, currentRoom, drawerOpen, notice, unread, online, typingByRoom, dialog, pins, search, account } from './state.js';
import { boot, typing, goTo, openSearch } from './actions.js';
import { replySnippet } from '../lib/messageText.js';
import { InviteGate } from './components/InviteGate.js';
import { Sidebar } from './components/Sidebar.js';
import { MessageList } from './components/MessageList.js';
import { Composer } from './components/Composer.js';
import { OnlineList, TypingLine } from './components/OnlineList.js';
import { ProfileDialog } from './components/ProfileDialog.js';
import { InvitesPanel } from './components/InvitesPanel.js';
import { MembersPanel } from './components/MembersPanel.js';
import { CardDialog } from './components/CardDialog.js';
import { SearchPanel } from './components/SearchPanel.js';
import { cardOf } from './components/ProfileCard.js';
import { Explorer, ExploreButton, HoverLabel } from './components/Explorer.js';
import { explore, enterExplore } from './figureLink.js';

// The newest pin under the header; with several, the arrow steps through them.
function PinBar() {
  const list = pins.value;
  const [i, setI] = useState(0);
  if (!list.length) return null;
  const m = list[i % list.length];
  return html`
    <div class="pin-bar" key=${m.id}>
      <svg class="pin-glyph" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>
      <button type="button" class="pin-open" onClick=${() => goTo(m.id)}>
        <span class="pin-label">Kitűzve${list.length > 1 ? ` · ${(i % list.length) + 1}/${list.length}` : ''}</span>
        <span class="pin-text"><b>${cardOf(m.user_id).profile.username}:</b> ${replySnippet(m, 140)}</span>
      </button>
      ${list.length > 1 && html`<button type="button" class="pin-next" aria-label="Következő kitűzött üzenet" onClick=${() => setI(i + 1)}>›</button>`}
    </div>`;
}

function Chat() {
  const room = currentRoom.value;
  const total = [...unread.value.values()].reduce((a, b) => a + b, 0);
  useEffect(() => { document.title = total ? `(${total}) mindspace` : 'mindspace'; }, [total]);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  return html`
    <div class=${`shell${drawerOpen.value ? ' drawer-open' : ''}${explore.value.on ? ' away' : ''}`} inert=${explore.value.on}>
      <${Sidebar}><${OnlineList} /></${Sidebar}>
      <button type="button" class="scrim" aria-label="Oldalsáv bezárása" onClick=${() => { drawerOpen.value = false; }}></button>
      <main class="chat">
        <header class="chat-head">
          <button type="button" class="menu-btn" aria-label="Oldalsáv" aria-expanded=${drawerOpen.value}
            onClick=${() => { drawerOpen.value = !drawerOpen.value; }}>☰</button>
          <div class="chat-title-wrap">
            <h1 class="chat-title">Fő chat</h1>
            <span class="chat-sub">mindenki egy helyen</span>
          </div>
          <span class="chat-head-meta"><i class="live-dot"></i>${online.value.length} bent</span>
          <button type="button" class="head-btn" aria-label="Keresés (Ctrl+K)" title="Keresés (Ctrl+K)"
            aria-pressed=${search.value.open} onClick=${() => openSearch()}>
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
          </button>
          <${ExploreButton} onClick=${() => enterExplore()} />
        </header>
        ${search.value.open && html`<${SearchPanel} />`}
        <${PinBar} />
        ${account.value.needsPassword && html`<p class="notice quiet" role="status">A Discordos belépés megszűnt. Állíts be jelszót, hogy később is be tudj lépni.
          <button type="button" class="linklike" onClick=${() => { dialog.value = 'profile'; }}>Jelszó beállítása</button></p>`}
        ${notice.value && html`<p class="notice" role="status">${notice.value}</p>`}
        ${room
          ? html`
            <${MessageList} key=${room.id} roomId=${room.id} />
            <${TypingLine} names=${typingByRoom.value[room.id]} />
            <${Composer} key=${room.id} placeholder="Írj a fő chatbe…" onTyping=${typing} />`
          : html`<p class="timeline-empty">A fő chat még nincs beállítva.</p>`}
      </main>
    </div>
    ${explore.value.on && html`<${Explorer} />`}
    <${HoverLabel} />
      ${dialog.value === 'profile' && html`<${ProfileDialog} />`}
      ${dialog.value === 'invites' && html`<${InvitesPanel} />`}
      ${dialog.value === 'members' && html`<${MembersPanel} />`}
      ${dialog.value === 'card' && html`<${CardDialog} />`}`;
}

export function App() {
  useEffect(() => { boot(); }, []);
  if (phase.value === 'loading') return html`<p class="boot">Belépés a térbe…</p>`;
  if (phase.value === 'invite') return html`<${InviteGate} />`;
  if (phase.value === 'error') return html`<p class="boot error">${notice.value} <a href="">Újrapróbálom</a></p>`;
  return html`<${Chat} />`;
}
