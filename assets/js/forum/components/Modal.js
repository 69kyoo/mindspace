// A centred panel over the chat. Esc, the × or a click outside closes it.
import { html } from 'htm/preact';
import { useEffect, useRef, useState } from 'preact/hooks';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Modal({ title, onClose, wide = false, bare = false, children }) {
  const box = useRef(null);
  const [closing, setClosing] = useState(false);
  const close = () => {
    if (closing) return;
    if (calm()) { onClose(); return; }
    setClosing(true);
    setTimeout(onClose, 190);
  };
  useEffect(() => {
    const prev = document.activeElement;
    box.current?.querySelector('input, button:not(.close)')?.focus();
    const onKey = (e) => e.key === 'Escape' && close();
    addEventListener('keydown', onKey);
    return () => { removeEventListener('keydown', onKey); prev?.focus?.(); };
  }, []);
  return html`
    <div class=${`modal-wrap${closing ? ' closing' : ''}`} onMouseDown=${(e) => e.target === e.currentTarget && close()}>
      ${bare
        ? html`<section ref=${box} class="modal bare" role="dialog" aria-modal="true" aria-label=${title}>
            <button type="button" class="close bare-close" aria-label="Bezárás" onClick=${close}>×</button>
            ${children}
          </section>`
        : html`<section ref=${box} class=${`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label=${title}>
            <header class="modal-head">
              <h2>${title}</h2>
              <button type="button" class="close" aria-label="Bezárás" onClick=${close}>×</button>
            </header>
            <div class="modal-body">${children}</div>
          </section>`}
    </div>`;
}
