// The room's timeline: latest page first, older pages when scrolled to the top,
// stays pinned to the bottom while you are reading the newest messages.
import { html } from 'htm/preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { messagesByRoom, olderLeft } from '../state.js';
import { loadOlder, seen } from '../actions.js';
import { sameDay, dayLabel } from '../../lib/time.js';
import { Message } from './Message.js';

const GROUP_MS = 5 * 60e3;

export function MessageList({ roomId }) {
  const box = useRef(null);
  const pinned = useRef(true);
  const restoreFrom = useRef(null);
  const loading = useRef(false);
  const list = messagesByRoom.value[roomId];

  useEffect(() => { pinned.current = true; }, [roomId]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (restoreFrom.current != null) {
      el.scrollTop += el.scrollHeight - restoreFrom.current; // keep the reader's place
      restoreFrom.current = null;
    } else if (pinned.current) {
      el.scrollTop = el.scrollHeight;
    }
    if (pinned.current) seen(roomId);
  }, [list, roomId]);

  useEffect(() => {
    const onVisible = () => pinned.current && seen(roomId);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [roomId]);

  function onScroll() {
    const el = box.current;
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (pinned.current) seen(roomId);
    if (el.scrollTop < 160 && olderLeft.value[roomId] && !loading.current) {
      loading.current = true;
      restoreFrom.current = el.scrollHeight;
      loadOlder(roomId).catch(() => { restoreFrom.current = null; }).finally(() => { loading.current = false; });
    }
  }

  if (!list) return html`<div class="timeline"><p class="timeline-note">Betöltés…</p></div>`;

  return html`
    <div class="timeline" ref=${box} onScroll=${onScroll} role="log" aria-live="polite" aria-label="Üzenetek">
      ${olderLeft.value[roomId] ? html`<p class="timeline-note">Korábbi üzenetek betöltése…</p>`
        : list.length > 0 && html`<p class="timeline-note">Itt kezdődik a fő chat.</p>`}
      ${list.length === 0 && html`<p class="timeline-empty">Még senki nem írt ide. Kezdd te!</p>`}
      ${list.map((m, i) => {
        const prev = list[i - 1];
        const newDay = !prev || !sameDay(prev.created_at, m.created_at);
        const grouped = !newDay && prev.user_id === m.user_id && !prev.deleted && !m.deleted
          && new Date(m.created_at) - new Date(prev.created_at) < GROUP_MS;
        return html`
          ${newDay && html`<div class="day" key=${'d' + m.id}><span>${dayLabel(m.created_at)}</span></div>`}
          <${Message} key=${m.id} msg=${m} grouped=${grouped} />`;
      })}
    </div>`;
}
