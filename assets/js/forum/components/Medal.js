// A badge as a medal of light: a hexagon with the badge's glyph. Rarity decides how it glows.
import { html } from 'htm/preact';
import { badgeById, RARITY_NAME } from '../../lib/profileCard.js';

const HEX = 'M20 2.5 35.2 11.25v17.5L20 37.5 4.8 28.75v-17.5z';

export function Medal({ id, size = 40, locked = false, label = true }) {
  const b = badgeById.get(id);
  if (!b) return null;
  const title = `${b.name} · ${RARITY_NAME[b.rarity]}${locked ? ' (még nincs meg)' : ''}: ${b.desc}`;
  return html`
    <span class=${`medal r-${b.rarity}${locked ? ' locked' : ''}`} style=${`--m:${size}px`}
      role=${label ? 'img' : undefined} aria-label=${label ? title : undefined} aria-hidden=${label ? undefined : 'true'} title=${title}>
      <svg viewBox="0 0 40 40" width=${size} height=${size} aria-hidden="true">
        <path class="medal-hex" d=${HEX} />
        <path class="medal-hex inner" d=${HEX} transform="translate(20 20) scale(0.8) translate(-20 -20)" />
        <g transform="translate(10 10) scale(0.8333)"><path class="medal-glyph" d=${b.glyph} /></g>
      </svg>
    </span>`;
}
