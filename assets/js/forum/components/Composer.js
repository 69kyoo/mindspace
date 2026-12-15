// Message box: Enter sends, Shift+Enter makes a new line. Images: 📎, paste or drop.
import { html } from 'htm/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { send, cancelReply, jumpTo } from '../actions.js';
import { replyTo } from '../state.js';
import { replySnippet } from '../../lib/messageText.js';
import { cardOf } from './ProfileCard.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { validateUpload, IMAGE_TYPES } from '../../lib/upload.js';

const MAX = 4000;

export function Composer({ placeholder, onTyping }) {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const area = useRef(null);
  const picker = useRef(null);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function grow() {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }

  function attach(f) {
    if (!f) return;
    const problem = validateUpload(f);
    if (problem) return setError(problem);
    setError('');
    setFile(f);
    area.current?.focus();
  }

  async function submit(e) {
    e?.preventDefault();
    if (busy || (!text.trim() && !file)) return;
    if (text.length > MAX) return setError(authErrorMessage({ code: 'message_too_long' }));
    setBusy(true);
    setError('');
    try {
      await send(text, { file });
      setText('');
      setFile(null);
      requestAnimationFrame(() => { grow(); area.current?.focus(); });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) submit(e);
    if (e.key === 'Escape' && replyTo.value) { e.stopPropagation(); cancelReply(); }
  }

  function onPaste(e) {
    const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); attach(f); }
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    attach(e.dataTransfer?.files?.[0]);
  }

  const canSend = !busy && (text.trim() || file);
  const answering = replyTo.value;
  return html`
    <form class=${`composer${dragging ? ' dragging' : ''}`} onSubmit=${submit}
      onDragOver=${(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave=${() => setDragging(false)} onDrop=${onDrop}>
      ${answering && html`
        <div class="reply-bar" key=${answering.id}>
          <button type="button" class="reply-to" onClick=${() => jumpTo(answering.id)}>
            <span>Válasz neki: <b>${cardOf(answering.user_id).profile.username}</b></span>
            <span class="reply-snip">${replySnippet(answering)}</span>
          </button>
          <button type="button" class="reply-x" aria-label="Válasz elvetése" onClick=${cancelReply}>×</button>
        </div>`}
      ${preview && html`
        <div class="attach-preview">
          <img src=${preview} alt="A csatolt kép előnézete" />
          <button type="button" aria-label="Kép eltávolítása" onClick=${() => setFile(null)}>×</button>
        </div>`}
      <button type="button" class="attach" aria-label="Kép csatolása" title="Kép csatolása"
        onClick=${() => picker.current.click()}>＋</button>
      <input ref=${picker} type="file" accept=${IMAGE_TYPES.join(',')} hidden
        onChange=${(e) => { attach(e.currentTarget.files[0]); e.currentTarget.value = ''; }} />
      <textarea ref=${area} rows="1" value=${text} placeholder=${placeholder} aria-label=${placeholder}
        onInput=${(e) => { setText(e.currentTarget.value); grow(); onTyping?.(); }}
        onKeyDown=${onKeyDown} onPaste=${onPaste} maxlength=${MAX + 200}></textarea>
      <button type="submit" class="send" disabled=${!canSend}>${busy && file ? 'Feltöltés…' : 'Küldés'}</button>
      ${(error || text.length > MAX - 300) && html`
        <p class="composer-note" role="alert">${error || `${text.length} / ${MAX}`}</p>`}
    </form>`;
}
