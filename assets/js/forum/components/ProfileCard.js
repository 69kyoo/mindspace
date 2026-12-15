// Everyone's profile card: a pane of glass lit by the owner's chosen effect, a framed portrait,
// the name in its style, featured badges, numbers and the full badge shelf.
import { html } from 'htm/preact';
import { profiles, stats, me } from '../state.js';
import { Avatar } from './Avatar.js';
import { Medal } from './Medal.js';
import { BADGES, earnedBadges, displayCard, tintLight, RARITY_NAME, badgeById } from '../../lib/profileCard.js';

// What the app knows about one member's card, with locked choices already replaced.
export function cardOf(userId) {
  const profile = profiles.value.get(userId) ?? (me.value?.id === userId ? me.value : null)
    ?? { id: userId, username: 'ismeretlen', avatar_url: null, bio: '', card: {} };
  const s = stats.value.get(userId) ?? null;
  const earned = earnedBadges(s);
  return { profile, stats: s, earned, card: displayCard(profile.card, earned) };
}

// Portrait with its frame; `still` keeps the frame lit but not moving (timelines, lists).
export function FramedAvatar({ profile, frame = 'none', size = 32, still = false }) {
  return html`
    <span class=${`framed f-${frame}${still ? ' still' : ''}`} style=${`--s:${size}px`}>
      <${Avatar} profile=${profile} size=${size} />
      ${frame !== 'none' && html`<i class="frame-fx" aria-hidden="true"></i><i class="frame-fx2" aria-hidden="true"></i>`}
    </span>`;
}

export function NameTag({ name, style = 'plain', tag = 'span', cls = '' }) {
  const Tag = tag;
  return html`<${Tag} class=${`nm nm-${style} ${cls}`} data-text=${name}>${name}</${Tag}>`;
}

const NERVES = [
  'M180 0 C 170 90 200 150 180 230 S 150 380 180 520',
  'M180 120 C 120 140 70 120 0 170', 'M180 120 C 240 140 290 120 360 170',
  'M175 260 C 110 300 60 290 0 340', 'M185 260 C 250 300 300 290 360 340',
  'M180 360 C 140 420 120 460 90 520', 'M180 360 C 220 420 240 460 270 520',
];

// The moving layer behind the card's content.
export function Effect({ effect }) {
  if (effect === 'stars') return html`<div class="pc-fx" aria-hidden="true"><i class="l1"></i><i class="l2"></i><i class="l3"></i></div>`;
  if (effect === 'pulse') {
    const paths = NERVES.map((d, k) => html`<path key=${k} d=${d} pathLength="100" style=${`--d:${(k % 4) * 0.55}s`} />`);
    return html`
      <div class="pc-fx" aria-hidden="true">
        <svg viewBox="0 0 360 520" preserveAspectRatio="none"><g class="base">${paths}</g><g class="spark">${paths}</g></svg>
      </div>`;
  }
  return html`<div class="pc-fx" aria-hidden="true"><i></i><i></i></div>`;
}

const joinedLabel = (s) => (s?.joined_at
  ? new Date(s.joined_at).toLocaleDateString('hu-HU', { year: 'numeric', month: 'long' })
  : '');
const n = (v) => (v == null ? '–' : v.toLocaleString('hu-HU'));

function tilt(e) {
  const el = e.currentTarget;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  el.style.setProperty('--rx', `${(0.5 - y) * 7}deg`);
  el.style.setProperty('--ry', `${(x - 0.5) * 9}deg`);
  el.style.setProperty('--mx', `${x * 100}%`);
  el.style.setProperty('--my', `${y * 100}%`);
}
function untilt(e) {
  for (const k of ['--rx', '--ry', '--mx', '--my']) e.currentTarget.style.removeProperty(k);
}

export function ProfileCard({ data, live = true, onEdit }) {
  const { profile, stats: s, earned, card } = data;
  const role = s?.role === 'admin' ? 'Admin' : s ? 'Tag' : '';
  const joined = joinedLabel(s);
  return html`
    <article class=${`pcard fx-${card.effect}${live ? '' : ' still'}`} style=${`--tint:${tintLight(card.tint)}`}
      aria-label=${`${profile.username} profilkártyája`}
      onPointerMove=${live ? tilt : undefined} onPointerLeave=${live ? untilt : undefined}>
      <${Effect} effect=${card.effect} />
      <div class="pc-sheen" aria-hidden="true"></div>
      <div class="pc-body">
        <div class="pc-portrait">
          <${FramedAvatar} profile=${profile} frame=${card.frame} size=${104} still=${!live} />
        </div>
        <${NameTag} name=${profile.username} style=${card.name} tag="h2" cls="pc-name" />
        ${card.tagline && html`<p class="pc-tagline">${card.tagline}</p>`}
        ${(role || joined) && html`<p class="pc-meta">${[role, joined && `tag ${joined} óta`].filter(Boolean).join(' · ')}</p>`}
        ${profile.bio && html`<p class="pc-bio">${profile.bio}</p>`}
        ${card.featured.length > 0 && html`
          <ul class="pc-featured" aria-label="Kiemelt jelvények">
            ${card.featured.map((id) => {
              const b = badgeById.get(id);
              return html`<li key=${id}><${Medal} id=${id} size=${52} label=${false} />
                <span class="pc-fname">${b.name}</span><span class=${`pc-rarity r-${b.rarity}`}>${RARITY_NAME[b.rarity]}</span></li>`;
            })}
          </ul>`}
        <dl class="pc-stats">
          <div><dt>Üzenet</dt><dd>${n(s?.messages)}</dd></div>
          <div><dt>Kapott reakció</dt><dd>${n(s?.reactions_received)}</dd></div>
          <div><dt>Behívott</dt><dd>${n(s?.invites_used)}</dd></div>
        </dl>
        <div class="pc-shelf">
          <div class="pc-shelf-head"><span>Jelvények</span><span>${earned.length} / ${BADGES.length}</span></div>
          ${earned.length
            ? html`<div class="pc-shelf-row">${earned.map((id) => html`<${Medal} key=${id} id=${id} size=${30} />`)}</div>`
            : html`<p class="pc-empty">Még egy sincs. Az első üzenet már hoz egyet.</p>`}
        </div>
        ${onEdit && html`<button type="button" class="pc-edit" onClick=${onEdit}>Kártya szerkesztése</button>`}
      </div>
    </article>`;
}
