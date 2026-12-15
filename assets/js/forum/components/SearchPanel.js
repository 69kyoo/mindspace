// Search in the main chat: type at least two characters; a hit jumps to the message in context.
import { html } from 'htm/preact';
import { useEffect, useRef } from 'preact/hooks';
import { search, me } from '../state.js';
import { runSearch, closeSearch, goTo } from '../actions.js';
import { formatTime } from '../../lib/time.js';
import { cardOf, NameTag } from './ProfileCard.js';
import { tintLight } from '../../lib/profileCard.js';

// The hit's text with every occurrence of the query marked.
function Marked({ text, query }) {
  const q = query.trim().toLowerCase();
  if (!q) return text;
  const out = [];
  let at = 0;
  const low = text.toLowerCase();
  for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, at)) {
    out.push(text.slice(at, i), html`<mark>${text.slice(i, i + q.length)}</mark>`);
    at = i + q.length;
  }
  out.push(text.slice(at));
  return out;
}

export function SearchPanel() {
  const { query, results, busy } = search.value;
  const input = useRef(null);
  const timer = useRef(0);
  useEffect(() => { input.current?.focus(); }, []);

  function onInput(e) {
    const q = e.currentTarget.value;
    search.value = { ...search.value, query: q };
    clearTimeout(timer.current);
    if (q.trim().length < 2) { search.value = { ...search.value, query: q, results: null, busy: false }; return; }
    timer.current = setTimeout(() => runSearch(q), 220);
  }
  const mentionMe = () => {
    const q = `@${me.value.username}`;
    search.value = { ...search.value, query: q };
    runSearch(q);
  };

  return html`
    <section class="search-panel" role="search" onKeyDown=${(e) => e.key === 'Escape' && closeSearch()}>
      <div class="search-row">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        <input ref=${input} value=${query} onInput=${onInput} placeholder="Keresés a fő chatben" aria-label="Keresés a fő chatben" />
        <button type="button" class="chip" onClick=${mentionMe}>Említéseim</button>
        <button type="button" class="search-x" aria-label="Keresés bezárása" onClick=${closeSearch}>×</button>
      </div>
      ${busy && html`<p class="search-note">Keresés…</p>`}
      ${!busy && results && !results.length && html`<p class="search-note">Nincs találat erre: „${query.trim()}”.</p>`}
      ${!busy && results?.length > 0 && html`
        <ol class="search-hits">${results.map((m) => {
          const { profile, card } = cardOf(m.user_id);
          return html`
            <li key=${m.id}><button type="button" class="hit" style=${`--tint:${tintLight(card.tint)}`}
              onClick=${async () => { if (await goTo(m.id)) closeSearch(); }}>
              <span class="hit-head"><${NameTag} name=${profile.username} style=${card.name} /><time>${formatTime(m.created_at)}</time></span>
              <span class="hit-body"><${Marked} text=${m.body} query=${query} /></span>
            </button></li>`;
        })}</ol>`}
    </section>`;
}
