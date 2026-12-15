import { html } from 'htm/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { usernames, me, profiles } from '../state.js';
import { getApi, edit, openCard, quoteOf, jumpTo } from '../actions.js';
import { parseMessage, mentions, replySnippet } from '../../lib/messageText.js';
import { tintLight } from '../../lib/profileCard.js';
import { cardOf, FramedAvatar, NameTag } from './ProfileCard.js';
import { Medal } from './Medal.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { ReactionBar } from './ReactionBar.js';
import { MessageTools } from './MessageTools.js';
import { formatTime } from '../../lib/time.js';

export function Body({ text }) {
  return parseMessage(text, usernames.value).map((t) => {
    if (t.type === 'link') return html`<a href=${t.value} target="_blank" rel="noopener noreferrer nofollow">${t.value}</a>`;
    if (t.type === 'mention') {
      const who = [...profiles.value.values()].find((p) => p.username.toLowerCase() === t.value.toLowerCase());
      return html`<button type="button" class="mention" onClick=${() => who && openCard(who.id)}>@${t.value}</button>`;
    }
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

// The line above a reply: who and what it answers. Click jumps to the original.
function Quote({ id, roomId }) {
  const q = quoteOf(id, roomId);
  if (q === undefined) return html`<div class="quote loading" aria-hidden="true"><span>…</span></div>`;
  const who = q ? cardOf(q.user_id).profile.username : null;
  return html`
    <button type="button" class="quote" onClick=${() => q && jumpTo(id)} disabled=${!q}
      aria-label=${q ? `Válasz neki: ${who}. Ugrás az eredetire` : 'Válasz egy már nem elérhető üzenetre'}>
      ${who && html`<b>${who}</b>`}<span>${replySnippet(q)}</span>
    </button>`;
}

export function Message({ msg, grouped }) {
  const [editing, setEditing] = useState(false);
  const [fresh] = useState(() => Date.now() - Date.parse(msg.created_at) < 8000);
  const { profile: author, card } = cardOf(msg.user_id);
  const forMe = !msg.deleted && msg.user_id !== me.value?.id && mentions(msg.body, me.value?.username);
  const showHead = !grouped || msg.reply_to != null || !!msg.pinned_at;
  const cls = `msg${grouped && !showHead ? ' grouped' : ''}${forMe ? ' mentions-me' : ''}${msg.pinned_at ? ' pinned' : ''}${editing ? ' editing' : ''}${fresh ? ' is-new' : ''}`;
  return html`
    <article class=${cls} data-id=${msg.id} tabindex="-1" style=${`--tint:${tintLight(card.tint)}`}>
      <div class="msg-side">${showHead
        ? html`<button type="button" class="who-btn" onClick=${() => openCard(author.id)} aria-label=${`${author.username} profilkártyája`}>
            <${FramedAvatar} profile=${author} frame=${card.frame} size=${32} still=${true} /></button>`
        : html`<time class="msg-time-side" datetime=${msg.created_at}>${formatTime(msg.created_at).slice(-5)}</time>`}</div>
      <div class="msg-main">
        ${msg.reply_to != null && html`<${Quote} id=${msg.reply_to} roomId=${msg.room_id} />`}
        ${showHead && html`
          <header class="msg-head">
            <button type="button" class="msg-author" onClick=${() => openCard(author.id)}>
              <${NameTag} name=${author.username} style=${card.name} />
            </button>
            ${card.featured[0] && html`<${Medal} id=${card.featured[0]} size=${16} />`}
            <time class="msg-time" datetime=${msg.created_at}>${formatTime(msg.created_at)}</time>
            ${msg.pinned_at && html`<span class="pin-tag">kitűzve</span>`}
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
      </div>
      ${!editing && html`<${MessageTools} msg=${msg} onEdit=${() => setEditing(true)} />`}
    </article>`;
}
