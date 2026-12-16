// Exploring the body: the structures above, its regions on the left, and what the chosen region or
// star has to tell on the right. The body itself is the canvas behind; this is only its legend.
import { html } from 'htm/preact';
import { useEffect, useRef } from 'preact/hooks';
import * as S from '../state.js';
import { explore, hover, log, hasFigure, act, openStructure, selectRegion, leaveExplore, overview } from '../figureLink.js';
import { REGIONS, SHORT, STRUCTURES, fullName, tell } from '../../lib/anatomy.js';
import { replySnippet } from '../../lib/messageText.js';
import { formatTime } from '../../lib/time.js';
import { cardOf } from './ProfileCard.js';

const snapshot = () => ({
  me: S.me.value, messages: S.messagesByRoom.value[S.currentRoomId.value] ?? [], reactions: S.reactionsByMessage.value, pins: S.pins.value,
  online: S.online.value, profiles: S.profiles.value, typing: S.typingByRoom.value[S.currentRoomId.value] ?? [], isAdmin: S.isAdmin.value, log: log.value, now: new Date(),
});

function Story({ id }) {
  const t = id && tell(id, snapshot());
  if (!t) return null;
  return html`
    <div class="ex-story">
      <p>${t.text}</p>
      ${t.items?.length > 0 && html`<ul>${t.items.map((it, i) => html`
        <li key=${i}>${it.act
          ? html`<button type="button" onClick=${() => act(it.act)}>${it.by && html`<b>${it.by}</b>`}<span>${it.text}</span></button>`
          : html`<span class="ex-plain">${it.text}</span>`}</li>`)}</ul>`}
      ${t.act && html`<button type="button" class="ex-do" onClick=${() => act(t.act.do)}>${t.act.label}</button>`}
    </div>`;
}

function Info() {
  const { structure, region, star } = explore.value;
  const r = REGIONS[structure].find((x) => x.id === region);
  if (star?.message) {
    const m = star.message;
    return html`
      <aside class="ex-info" key=${`m${m.id}`} aria-live="polite">
        <span class="ex-kind">Üzenet csillaga</span>
        <h2>${cardOf(m.user_id).profile.username}</h2>
        <p class="ex-latin">${formatTime(m.created_at)} · ${fullName(star)}</p>
        <p class="ex-msg">${replySnippet(m, 220)}</p>
        <p class="ex-note">A vonal a szerző többi üzenetét köti össze, sorrendben.</p>
        <div class="ex-acts">
          <button type="button" class="ex-do" onClick=${() => act({ type: 'goTo', id: m.id })}>Ugrás az üzenethez</button>
          <button type="button" class="linklike" onClick=${() => act({ type: 'card', id: m.user_id })}>Profil</button>
        </div>
      </aside>`;
  }
  if (star) {
    return html`
      <aside class="ex-info" key=${`s${star.slot}`} aria-live="polite">
        <span class="ex-kind">Egy csillag a ${STRUCTURES.find((s) => s.id === structure).hu.toLowerCase()} pontjai közül</span>
        <h2>${fullName(star)}</h2>
        ${star.latin && html`<p class="ex-latin">${star.latin}</p>`}
        ${r && html`<p class="ex-note">Része: ${r.hu}</p>`}
        ${star.path >= 0 && (structure === 'nerves' || star.kind === 2) && html`<p class="ex-note">Idegpályán ${Math.round(star.path)} cm-re az agytól.</p>`}
        ${r?.story && html`<${Story} id=${r.story} />`}
      </aside>`;
  }
  if (r) {
    return html`
      <aside class="ex-info" key=${r.id} aria-live="polite">
        <h2>${r.hu}</h2>
        <p class="ex-latin">${r.latin}</p>
        <${Story} id=${r.story} />
      </aside>`;
  }
  return null;
}

export function Explorer() {
  const { structure, region, star } = explore.value;
  const box = useRef(null);
  useEffect(() => { box.current?.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true }); }, []);
  const onTabs = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const i = STRUCTURES.findIndex((s) => s.id === structure), next = STRUCTURES[(i + step + STRUCTURES.length) % STRUCTURES.length];
    openStructure(next.id); e.currentTarget.children[STRUCTURES.indexOf(next)].focus();
  };
  return html`
    <section class="explorer" ref=${box} aria-label="A test felfedezése">
      <header class="ex-top">
        <button type="button" class="ex-back" onClick=${leaveExplore}><span aria-hidden="true">←</span> Vissza a chathez</button>
        <div class="ex-tabs" role="tablist" aria-label="Szerkezetek" onKeyDown=${onTabs}>
          ${STRUCTURES.map((s) => html`<button type="button" role="tab" key=${s.id} aria-selected=${structure === s.id} tabindex=${structure === s.id ? 0 : -1}
            title=${s.note} onClick=${() => openStructure(s.id)}>${s.hu}</button>`)}
        </div>
      </header>
      <nav class="ex-regions" aria-label="Testrészek">
        <ul>${REGIONS[structure].map((r) => html`
          <li key=${r.id}><button type="button" aria-pressed=${region === r.id} onClick=${() => selectRegion(r.id)}>
            <span>${r.hu}</span>${r.story && html`<small>${SHORT[r.story]}</small>`}
          </button></li>`)}</ul>
      </nav>
      <${Info} />
      <footer class="ex-foot">
        ${(region || star) && html`<button type="button" class="linklike" onClick=${overview}>Teljes nézet</button>`}
        <span class="ex-hint mouse">Húzd a forgatáshoz, görgess a közelítéshez, kattints egy csillagra</span>
        <span class="ex-hint touch">Húzd, csípd, koppints</span>
        <a class="ex-credit" href="https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html" target="_blank" rel="noopener noreferrer"
          title="BodyParts3D, © The Database Center for Life Science, CC Attribution 4.0 International">Anatómia: BodyParts3D, © DBCLS, CC BY 4.0</a>
      </footer>
    </section>`;
}

/** The name that follows the pointer over a star. */
export function HoverLabel() {
  const h = hover.value;
  if (!h) return null;
  const flip = h.x > innerWidth - 260;
  return html`<div class=${`star-label${flip ? ' flip' : ''}`} style=${`transform:translate(${Math.round(h.x)}px, ${Math.round(h.y)}px)`} aria-hidden="true">
    <div><b>${h.title}</b>${h.note && html`<span>${h.note}</span>`}</div></div>`;
}

export function ExploreButton({ onClick }) {
  if (!hasFigure.value) return null;
  return html`
    <button type="button" class="head-btn" aria-label="A test felfedezése" title="A test felfedezése" onClick=${onClick}>
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
        <circle cx="12" cy="5" r="2.6"/><path d="M12 7.6v7M7.5 10.2c1.5 1 3 1.4 4.5 1.4s3-.4 4.5-1.4M12 14.6L9.4 21M12 14.6l2.6 6.4"/>
      </svg>
    </button>`;
}
