// A centred panel over the chat. Esc, the × or a click outside closes it.
import { html } from 'htm/preact';
import { useEffect, useRef } from 'preact/hooks';

export function Modal({ title, onClose, wide = false, children }) {
  const box = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    box.current?.querySelector('input, button:not(.close)')?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, []);
  return html`
    <div class="modal-wrap" onMouseDown=${(e) => e.target === e.currentTarget && onClose()}>
      <section ref=${box} class=${`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label=${title}>
        <header class="modal-head">
          <h2>${title}</h2>
          <button type="button" class="close" aria-label="Bezárás" onClick=${onClose}>×</button>
        </header>
        <div class="modal-body">${children}</div>
      </section>
    </div>`;
}
