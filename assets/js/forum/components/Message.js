import { html } from 'htm/preact';
import { useEffect, useState } from 'preact/hooks';
import { profiles, usernames } from '../state.js';
import { getApi } from '../actions.js';
import { parseMessage } from '../../lib/messageText.js';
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

export function Message({ msg, grouped, children }) {
  const author = profiles.value.get(msg.user_id) ?? { id: msg.user_id, username: 'ismeretlen' };
  return html`
    <article class=${`msg${grouped ? ' grouped' : ''}`} data-id=${msg.id}>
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
          : html`
            ${msg.body && html`<p class="msg-body"><${Body} text=${msg.body} /></p>`}
            ${msg.image_path && html`<${MessageImage} path=${msg.image_path} />`}`}
        ${children}
      </div>
    </article>`;
}
