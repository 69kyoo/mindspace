import { html } from 'htm/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { profiles, usernames, me, replyCountByMessage } from '../state.js';
import { getApi, edit, openThread } from '../actions.js';
import { parseMessage, mentions } from '../../lib/messageText.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { ReactionBar } from './ReactionBar.js';
import { MessageTools } from './MessageTools.js';
import { formatTime } from '../../lib/time.js';
import { colorFor } from '../../lib/colors.js';
import { Avatar } from './Avatar.js';

export function Body({ text }) {
  return parseMessage(text, usernames.value).map((t) => {
    if (t.type === 'link') return html`<a href=${t.value} target="_blank" rel="noopener noreferrer nofollow">${t.value}</a>`;
    if (t.type === 'mention') return html`<span class="mention">@${t.value}</span>`;
    return t.value;
  });
}

export function MessageImage({ path }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let live = true;
    getApi().imageUrl(path).then((u) => live && setSrc(u)).catch(() => {});
    return () => { live = false; };
  }, [path]);
  if (!src) return html`<div class="msg-image placeholder" aria-label="Kép betöltése"></div>`;
  return html`<a class="msg-image" href=${src} target="_blank" rel="noopener"><img src=${src} alt="Csatolt kép" loading="lazy" /></a>`;
}

function EditBox({ msg, onDone }) {
  const [text, setText] = useState(msg.body);
  const [error, setError] = useState('');
  const box = useRef(null);
  useEffect(() => { const el = box.current; el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, []);
  async function save() {
    if (text === msg.body) return onDone();
    try { await edit(msg.id, text); onDone(); } catch (err) { setError(authErrorMessage(err)); }
  }
  return html`
    <div class="edit-box">
      <textarea ref=${box} value=${text} rows="2" maxlength="4000" aria-label="Üzenet szerkesztése"
        onInput=${(e) => setText(e.currentTarget.value)}
        onKeyDown=${(e) => {
          if (e.key === 'Escape') onDone();
          if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); }
        }}></textarea>
      <div class="edit-actions">
        <span>Enter: mentés · Esc: mégse</span>
        <button type="button" class="linklike" onClick=${onDone}>Mégse</button>
        <button type="button" class="save" onClick=${save}>Mentés</button>
      </div>
      ${error && html`<p class="message" role="alert">${error}</p>`}
    </div>`;
}

export function Message({ msg, grouped, inThread = false }) {
  const [editing, setEditing] = useState(false);
  const [fresh] = useState(() => Date.now() - Date.parse(msg.created_at) < 8000);
  const author = profiles.value.get(msg.user_id) ?? { id: msg.user_id, username: 'ismeretlen' };
  const forMe = !msg.deleted && msg.user_id !== me.value?.id && mentions(msg.body, me.value?.username);
  const replies = !inThread && msg.parent_id == null ? replyCountByMessage.value.get(msg.id) ?? 0 : 0;
  const cls = `msg${grouped ? ' grouped' : ''}${forMe ? ' mentions-me' : ''}${editing ? ' editing' : ''}${fresh ? ' is-new' : ''}`;
  return html`
    <article class=${cls} data-id=${msg.id} tabindex="-1">
      <div class="msg-side">${grouped
        ? html`<time class="msg-time-side" datetime=${msg.created_at}>${formatTime(msg.created_at).slice(-5)}</time>`
        : html`<${Avatar} profile=${author} />`}</div>
      <div class="msg-main">
        ${!grouped && html`
          <header class="msg-head">
            <span class="msg-author" style=${`color:${colorFor(author.id)}`}>${author.username}</span>
            <time class="msg-time" datetime=${msg.created_at}>${formatTime(msg.created_at)}</time>
          </header>`}
        ${msg.deleted
          ? html`<p class="msg-body deleted">Az üzenetet törölték</p>`
          : editing
            ? html`<${EditBox} msg=${msg} onDone=${() => setEditing(false)} />`
            : html`
              ${msg.body && html`<p class="msg-body"><${Body} text=${msg.body} />${msg.edited_at
                && html` <span class="edited" title=${formatTime(msg.edited_at)}>(szerkesztve)</span>`}</p>`}
              ${msg.image_path && html`<${MessageImage} path=${msg.image_path} />`}`}
        <${ReactionBar} messageId=${msg.id} />
        ${replies > 0 && html`
          <button type="button" class="replies" onClick=${() => openThread(msg.id)}>↳ ${replies} válasz</button>`}
      </div>
      ${!editing && html`<${MessageTools} msg=${msg} canReply=${!inThread && msg.parent_id == null}
        onEdit=${() => setEditing(true)} />`}
    </article>`;
}
