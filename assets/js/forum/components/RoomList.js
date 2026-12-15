// Left rail: rooms (each a region of the brain, with its colour), new room, you.
import { html } from 'htm/preact';
import { useState } from 'preact/hooks';
import { rooms, currentRoomId, unread, isAdmin, me, profiles, dialog } from '../state.js';
import { openRoom, createRoom, deleteRoom, signOut, openCard } from '../actions.js';
import { validateRoomName } from '../../lib/roomName.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { colorFor } from '../../lib/colors.js';
import { Avatar } from './Avatar.js';

function NewRoom() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const problem = validateRoomName(name);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await createRoom(name.trim());
      setOpen(false); setName(''); setError('');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) return html`<button type="button" class="room-new" onClick=${() => setOpen(true)}>+ Új szoba</button>`;
  return html`
    <form class="room-form" onSubmit=${submit} novalidate>
      <input value=${name} onInput=${(e) => setName(e.currentTarget.value)} maxlength="24"
        placeholder="a szoba neve" aria-label="Az új szoba neve" autofocus
        onKeyDown=${(e) => e.key === 'Escape' && setOpen(false)} />
      <button type="submit" disabled=${busy}>Létrehozás</button>
      ${error && html`<p class="message" role="alert">${error}</p>`}
    </form>`;
}

export function RoomList({ children }) {
  async function remove(room) {
    if (!confirm(`Törlöd a(z) „${room.name}” szobát az összes üzenetével? Ez nem vonható vissza.`)) return;
    try { await deleteRoom(room.id); } catch (err) { alert(authErrorMessage(err)); }
  }
  const mine = me.value && (profiles.value.get(me.value.id) ?? me.value);

  return html`
    <nav class="rail" aria-label="Szobák">
      <div class="rail-head"><span class="wordmark-small">mindspace</span></div>
      <h2 class="group-title">SZOBÁK</h2>
      <ul class="room-list">
        ${rooms.value.map((room) => {
          const active = room.id === currentRoomId.value;
          const n = unread.value.get(room.id) ?? 0;
          return html`
            <li key=${room.id} class="room-item">
              <button type="button" class=${`room${active ? ' active' : ''}${n ? ' has-unread' : ''}`}
                aria-current=${active ? 'page' : undefined} onClick=${() => openRoom(room.id)}
                style=${`--c:${colorFor(room.id)}`}>
                <i class="dot" aria-hidden="true"></i>
                <span class="room-name">${room.name}</span>
                ${n > 0 && html`<span class="badge" aria-label=${`${n} olvasatlan`}>${n > 99 ? '99+' : n}</span>`}
              </button>
              ${isAdmin.value && html`<button type="button" class="room-del" onClick=${() => remove(room)}
                aria-label=${`A(z) ${room.name} szoba törlése`} title="Szoba törlése">×</button>`}
            </li>`;
        })}
      </ul>
      <${NewRoom} />
      <div class="rail-spacer"></div>
      ${children}
      ${mine && html`
        <div class="rail-links">
          <button type="button" class="rail-link" onClick=${() => { dialog.value = 'invites'; }}>Meghívók</button>
          ${isAdmin.value && html`<button type="button" class="rail-link" onClick=${() => { dialog.value = 'admin'; }}>Tagok</button>`}
        </div>
        <div class="me-card">
          <button type="button" class="me-name-btn" title="Profilkártyám" onClick=${() => openCard(mine.id)}>
            <${Avatar} profile=${mine} size=${28} />
            <span class="me-name">${mine.username}</span>
          </button>
          <button type="button" class="linklike" onClick=${signOut}>Kilépés</button>
        </div>`}
    </nav>`;
}
