// Everyone in the space, as a wall of small cards: who is in right now, admins, the most active.
// Admins also see who invited whom, the banned, and can ban or let back in.
import { html } from 'htm/preact';
import { useEffect, useState } from 'preact/hooks';
import { dialog, me, isAdmin, stats, profiles, online } from '../state.js';
import { getApi, openCard, refreshStats } from '../actions.js';
import { Modal } from './Modal.js';
import { Medal } from './Medal.js';
import { cardOf, FramedAvatar, NameTag } from './ProfileCard.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { tintLight, BADGES } from '../../lib/profileCard.js';
import { buildMembers, filterMembers, memberCounts } from '../../lib/memberDirectory.js';

const fmt = new Intl.NumberFormat('hu-HU');
const since = (iso) => (iso ? new Intl.DateTimeFormat('hu-HU', { year: 'numeric', month: 'short' }).format(new Date(iso)) : '–');
const TABS = [['all', 'Mindenki'], ['online', 'Bent van'], ['admins', 'Adminok'], ['banned', 'Kitiltva']];

function Tile({ row, onKick, onUnban, i }) {
  const { profile, card, earned } = cardOf(row.id);
  const medals = (card.featured.length ? card.featured : earned.map((b) => b.id)).slice(0, 3);
  const mine = row.id === me.value?.id;
  return html`
    <li class=${`mtile${row.online ? ' is-online' : ''}${row.banned ? ' is-banned' : ''}${row.role === 'admin' ? ' is-admin' : ''}`}
      style=${`--tint:${tintLight(card.tint)};--i:${Math.min(i, 12)}`}>
      <button type="button" class="mtile-main" onClick=${() => openCard(row.id)} aria-label=${`${row.username} profilkártyája`}>
        <span class="mtile-glow" aria-hidden="true"></span>
        <span class="mtile-portrait">
          <${FramedAvatar} profile=${profile.username === 'ismeretlen' ? { ...profile, username: row.username } : profile}
            frame=${card.frame} size=${58} still=${!row.online} />
          ${row.online && html`<i class="mtile-dot" title="Bent van"></i>`}
        </span>
        <span class="mtile-name"><${NameTag} name=${row.username} style=${card.name} /></span>
        <span class="mtile-line">${row.banned ? 'kitiltva' : card.tagline || (row.role === 'admin' ? 'a tér őre' : 'tag')}</span>
        <span class="mtile-medals">${medals.map((id) => html`<${Medal} key=${id} id=${id} size=${22} />`)}</span>
        <span class="mtile-stats">
          <span><b>${fmt.format(row.messages)}</b> üzenet</span>
          <span><b>${earned.length}</b>/${BADGES.length} jelvény</span>
          <span>${row.banned ? '' : `tag ${since(row.joined_at)} óta`}</span>
        </span>
        ${row.role === 'admin' && html`<span class="mtile-role">admin</span>`}
      </button>
      ${isAdmin.value && html`
        <footer class="mtile-admin">
          <span>${row.invited_by_name ? `meghívta: ${row.invited_by_name}` : row.role === 'admin' ? 'alapító' : ''}</span>
          ${row.banned
            ? html`<button type="button" class="linklike" onClick=${() => onUnban(row)}>Visszaengedés</button>`
            : !mine && row.role !== 'admin' && html`<button type="button" class="linklike danger" onClick=${() => onKick(row)}>Kitiltás</button>`}
        </footer>`}
    </li>`;
}

export function MembersPanel() {
  const api = getApi();
  const [overview, setOverview] = useState(null);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const loadOverview = () => isAdmin.value && api.adminOverview().then(setOverview).catch((err) => setError(authErrorMessage(err)));
  useEffect(() => { refreshStats(true); loadOverview(); }, []);

  async function kick(r) {
    if (!confirm(`Kitiltod ${r.username}-t? Azonnal kikerül, és amíg vissza nem engeded, nem tud újra belépni. Az üzenetei megmaradnak.`)) return;
    try { await api.kickMember(r.id); await loadOverview(); refreshStats(true); } catch (err) { setError(authErrorMessage(err)); }
  }
  async function unban(r) {
    if (!confirm(`Visszaengeded ${r.username}-t? Egy új meghívókóddal újra csatlakozhat.`)) return;
    try { await api.unbanMember(r.id); await loadOverview(); } catch (err) { setError(authErrorMessage(err)); }
  }

  const rows = buildMembers({ stats: stats.value, profiles: profiles.value, online: online.value, overview: isAdmin.value ? overview : null });
  const counts = memberCounts(rows);
  const shown = filterMembers(rows, { filter, query });
  const tabs = TABS.filter(([k]) => k !== 'banned' || isAdmin.value);
  return html`
    <${Modal} title="Tagok" wide onClose=${() => { dialog.value = null; }}>
      <div class="members">
        <div class="members-top">
          <p class="members-count"><b>${counts.all}</b> tag · <b>${counts.online}</b> bent van most</p>
          <input class="members-search" type="search" value=${query} placeholder="Név keresése"
            aria-label="Tag keresése név szerint" onInput=${(e) => setQuery(e.currentTarget.value)} />
        </div>
        <div class="segmented members-tabs" role="tablist" aria-label="Szűrés">
          ${tabs.map(([k, label]) => html`
            <button type="button" role="tab" key=${k} aria-selected=${filter === k} onClick=${() => setFilter(k)}>
              ${label} <span>${counts[k]}</span></button>`)}
        </div>
        ${error && html`<p class="message" role="alert">${error}</p>`}
        ${!stats.value.size ? html`<p class="timeline-note">Betöltés…</p>`
          : !shown.length ? html`<p class="timeline-note">${query ? `Nincs „${query.trim()}” nevű tag.` : 'Itt most nincs senki.'}</p>`
          : html`<ul class="mgrid" key=${filter}>${shown.map((r, i) => html`<${Tile} key=${r.id} row=${r} i=${i} onKick=${kick} onUnban=${unban} />`)}</ul>`}
      </div>
    </${Modal}>`;
}
