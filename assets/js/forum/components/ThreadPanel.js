// Right-hand panel: the parent message, its replies, and a composer for the thread.
import { html } from 'htm/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { threadParentId, threadMessages, currentRoomId, messagesByRoom } from '../state.js';
import { closeThread } from '../actions.js';
import { Message } from './Message.js';
import { Composer } from './Composer.js';

export function ThreadPanel() {
  const openId = threadParentId.value;
  const [shownId, setShownId] = useState(openId);
  useEffect(() => {
    if (openId) { setShownId(openId); return undefined; }
    const t = setTimeout(() => setShownId(null), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320);
    return () => clearTimeout(t);
  }, [openId]);
  const parentId = openId ?? shownId;
  const box = useRef(null);
  const replies = threadMessages.value;
  const parent = (messagesByRoom.value[currentRoomId.value] ?? []).find((m) => m.id === parentId);

  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [replies.length, parentId]);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeThread();
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  if (!parentId) return null;
  return html`
    <aside class=${`thread${openId ? '' : ' closing'}`} aria-label="Szál">
      <header class="thread-head">
        <h2>Szál</h2>
        <button type="button" class="close" onClick=${closeThread} aria-label="Szál bezárása">×</button>
      </header>
      <div class="thread-body" ref=${box}>
        ${parent ? html`<${Message} msg=${parent} inThread=${true} />` : html`<p class="timeline-note">…</p>`}
        <div class="thread-count">${replies.length ? `${replies.length} válasz` : 'Még nincs válasz.'}</div>
        ${replies.map((m) => html`<${Message} key=${m.id} msg=${m} inThread=${true} />`)}
      </div>
      <${Composer} key=${parentId} parentId=${parentId} placeholder="Válasz a szálban" />
    </aside>`;
}
