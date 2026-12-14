import { html } from 'htm/preact';
import { reactionsByMessage, me, profiles } from '../state.js';
import { toggleReaction } from '../actions.js';
import { summarizeReactions } from '../../lib/reactions.js';

export function ReactionBar({ messageId }) {
  const rows = reactionsByMessage.value.get(messageId) ?? [];
  const list = summarizeReactions(rows, me.value?.id);
  if (!list.length) return null;
  const who = (emoji) => rows.filter((r) => r.emoji === emoji)
    .map((r) => profiles.value.get(r.user_id)?.username ?? '?').join(', ');
  return html`
    <div class="reactions">
      ${list.map((r) => html`
        <button type="button" key=${r.emoji} class=${`chip${r.mine ? ' mine' : ''}`} title=${who(r.emoji)}
          aria-pressed=${r.mine} aria-label=${`${r.emoji} ${r.count}: ${who(r.emoji)}`}
          onClick=${() => toggleReaction(messageId, r.emoji)}>
          <span>${r.emoji}</span><b>${r.count}</b>
        </button>`)}
    </div>`;
}
