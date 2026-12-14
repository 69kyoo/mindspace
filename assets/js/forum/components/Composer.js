// Message box: Enter sends, Shift+Enter makes a new line.
import { html } from 'htm/preact';
import { useRef, useState } from 'preact/hooks';
import { send } from '../actions.js';
import { authErrorMessage } from '../../lib/authErrors.js';

const MAX = 4000;

export function Composer({ placeholder, parentId = null, onTyping }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const area = useRef(null);

  function grow() {
    const el = area.current;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  async function submit(e) {
    e?.preventDefault();
    if (busy || !text.trim()) return;
    if (text.length > MAX) return setError(authErrorMessage({ code: 'message_too_long' }));
    setBusy(true);
    setError('');
    try {
      await send(text, { parentId });
      setText('');
      requestAnimationFrame(() => { grow(); area.current?.focus(); });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) submit(e);
  }

  return html`
    <form class="composer" onSubmit=${submit}>
      <textarea ref=${area} rows="1" value=${text} placeholder=${placeholder} aria-label=${placeholder}
        onInput=${(e) => { setText(e.currentTarget.value); grow(); onTyping?.(); }}
        onKeyDown=${onKeyDown} maxlength=${MAX + 200}></textarea>
      <button type="submit" class="send" disabled=${busy || !text.trim()}>Küldés</button>
      ${(error || text.length > MAX - 300) && html`
        <p class="composer-note" role="alert">${error || `${text.length} / ${MAX}`}</p>`}
    </form>`;
}
