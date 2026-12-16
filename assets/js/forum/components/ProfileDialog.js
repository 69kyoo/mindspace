// "Profilom": name and picture, then the card itself (motto, bio, effect, frame, name style, light,
// featured badges) with a live preview, and the whole badge collection with progress.
import { html } from 'htm/preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { me, dialog, stats, account } from '../state.js';
import { saveProfile, saveCard, setPassword, signOut, refreshStats } from '../actions.js';
import { Avatar } from './Avatar.js';
import { Modal } from './Modal.js';
import { Medal } from './Medal.js';
import { ProfileCard, FramedAvatar, NameTag, Effect } from './ProfileCard.js';
import { authErrorMessage } from '../../lib/authErrors.js';
import { validatePassword } from '../../lib/validation.js';
import { validateUpload, IMAGE_TYPES } from '../../lib/upload.js';
import {
  BADGES, EFFECTS, FRAMES, NAME_STYLES, TINTS, RARITY_NAME, FEATURED_MAX, BIO_MAX, TAGLINE_MAX,
  earnedBadges, badgeProgress, isUnlocked, unlockLabel, normalizeCard, displayCard, validateBio, tintLight,
} from '../../lib/profileCard.js';

function Choice({ label, items, value, onPick, earned, render }) {
  return html`
    <fieldset class="choice">
      <legend>${label}</legend>
      <div class="choice-grid" role="radiogroup" aria-label=${label}>
        ${items.map((it) => {
          const open = isUnlocked(it, earned);
          const on = it.id === value;
          return html`
            <button type="button" key=${it.id} role="radio" aria-checked=${on} disabled=${!open}
              class=${`tile${on ? ' on' : ''}${open ? '' : ' locked'}`} title=${open ? it.name : unlockLabel(it)}
              onClick=${() => onPick(it.id)}>
              <span class="tile-art">${render(it)}</span>
              <span class="tile-name">${it.name}</span>
              ${!open && html`<span class="tile-lock">${RARITY_NAME[it.unlock]}</span>`}
            </button>`;
        })}
      </div>
    </fieldset>`;
}

// Not a form of its own: it lives inside the card editor's form and saves by itself.
function Password() {
  const [value, setValue] = useState('');
  const [said, setSaid] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);
  async function save() {
    const problem = validatePassword(value);
    if (problem) return setSaid({ text: problem });
    setBusy(true);
    try {
      await setPassword(value);
      setValue('');
      setSaid({ ok: true, text: 'Kész. Mostantól ezzel a jelszóval tudsz belépni.' });
    } catch (err) {
      setSaid({ text: authErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  }
  return html`
    <section class="ed-section">
      <h3>Belépés <em>${account.value.email}</em></h3>
      ${account.value.needsPassword && html`<p class="hint">Ehhez a fiókhoz még nincs jelszó. Adj meg egyet: ezzel és a fenti e-mail-címmel tudsz majd belépni.</p>`}
      <div class="password-row">
        <label class="field"><span>Új jelszó</span>
          <input type="password" value=${value} autocomplete="new-password" placeholder="legalább 8 karakter"
            onInput=${(e) => { setValue(e.currentTarget.value); setSaid(null); }}
            onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} /></label>
        <button type="button" class="ghost" disabled=${busy || !value} onClick=${save}>${busy ? 'Mentés…' : 'Jelszó mentése'}</button>
      </div>
      ${said && html`<p class=${`message${said.ok ? ' ok' : ''}`} role="status">${said.text}</p>`}
    </section>`;
}

export function ProfileDialog() {
  const mine = me.value;
  const start = normalizeCard(mine.card);
  const [name, setName] = useState(mine.username);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [cleared, setCleared] = useState(false);
  const [bio, setBio] = useState(mine.bio ?? '');
  const [card, setCard] = useState(start);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [urgent] = useState(account.value.needsPassword); // keeps its place once the password is set
  const picker = useRef(null);

  useEffect(() => { refreshStats(true); }, []);
  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const myStats = stats.value.get(mine.id) ?? null;
  const earned = earnedBadges(myStats);
  const set = (patch) => { setCard((c) => ({ ...c, ...(typeof patch === 'function' ? patch(c) : patch) })); setSaved(false); };

  function pick(f) {
    if (!f) return;
    const problem = validateUpload(f);
    if (problem) return setError(problem);
    setError('');
    setCleared(false);
    setFile(f);
    setSaved(false);
  }

  function toggleFeatured(id) {
    set((c) => {
      const has = c.featured.includes(id);
      if (!has && c.featured.length >= FEATURED_MAX) return {};
      return { featured: has ? c.featured.filter((x) => x !== id) : [...c.featured, id] };
    });
  }

  async function submit(e) {
    e.preventDefault();
    const bioProblem = validateBio(bio.trim());
    if (bioProblem) return setError(bioProblem);
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      if (name.trim() !== mine.username || file || cleared) {
        await saveProfile({ username: name.trim(), file, clearAvatar: cleared });
      }
      await saveCard({ bio, card: { ...card, tagline: card.tagline.trim() } });
      setFile(null);
      setCleared(false);
      setSaved(true);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const face = { ...mine, username: name.trim() || mine.username, bio: bio.trim(),
    avatar_url: preview ?? (cleared ? null : mine.avatar_url) };
  const previewData = { profile: face, stats: myStats, earned, card: displayCard(card, earned) };

  return html`
    <${Modal} title="Profilom" wide=${true} onClose=${() => { dialog.value = null; }}>
      <form class="editor" onSubmit=${submit}>
        <div class="editor-controls">
          <section class="ed-section">
            <h3>Alapok</h3>
            <div class="profile-pic">
              <${Avatar} profile=${face} size=${64} />
              <div class="profile-pic-actions">
                <button type="button" class="ghost" onClick=${() => picker.current.click()}>Kép feltöltése</button>
                ${(file || (mine.avatar_url && !cleared)) && html`
                  <button type="button" class="linklike" onClick=${() => { setFile(null); setCleared(true); setSaved(false); }}>Kép törlése</button>`}
                <input ref=${picker} type="file" accept=${IMAGE_TYPES.join(',')} hidden
                  onChange=${(e) => { pick(e.currentTarget.files[0]); e.currentTarget.value = ''; }} />
              </div>
            </div>
            <label class="field">
              <span>Név</span>
              <input value=${name} maxlength="20" autocomplete="nickname" required
                onInput=${(e) => { setName(e.currentTarget.value); setSaved(false); }} />
            </label>
            <p class="hint">3–20 karakter: betű, szám, _ vagy -.</p>
            <label class="field">
              <span>Mottó</span>
              <input value=${card.tagline} maxlength=${TAGLINE_MAX} placeholder="Egy sor, ami rólad szól"
                onInput=${(e) => set({ tagline: e.currentTarget.value })} />
            </label>
            <label class="field">
              <span>Bemutatkozás <em>${bio.length} / ${BIO_MAX}</em></span>
              <textarea rows="3" value=${bio} maxlength=${BIO_MAX} placeholder="Pár mondat magadról"
                onInput=${(e) => { setBio(e.currentTarget.value); setSaved(false); }}></textarea>
            </label>
          </section>

          ${urgent && html`<${Password} />`}

          <section class="ed-section">
            <h3>Megjelenés</h3>
            <p class="hint">A zárt elemeket egy elég ritka jelvény nyitja meg.</p>
            <${Choice} label="Háttér" items=${EFFECTS} value=${card.effect} earned=${earned}
              onPick=${(id) => set({ effect: id })}
              render=${(it) => html`<span class=${`pcard mini fx-${it.id}`} style=${`--tint:${tintLight(card.tint)}`}><${Effect} effect=${it.id} /></span>`} />
            <${Choice} label="Keret" items=${FRAMES} value=${card.frame} earned=${earned}
              onPick=${(id) => set({ frame: id })}
              render=${(it) => html`<span class="tile-frame" style=${`--tint:${tintLight(card.tint)}`}><${FramedAvatar} profile=${face} frame=${it.id} size=${34} /></span>`} />
            <${Choice} label="Név" items=${NAME_STYLES} value=${card.name} earned=${earned}
              onPick=${(id) => set({ name: id })}
              render=${(it) => html`<span style=${`--tint:${tintLight(card.tint)}`}><${NameTag} name=${face.username} style=${it.id} /></span>`} />
            <${Choice} label="Fény" items=${TINTS} value=${card.tint} earned=${earned}
              onPick=${(id) => set({ tint: id })}
              render=${(it) => html`<i class="tint-dot" style=${`--tint:${it.light}`}></i>`} />
          </section>

          <section class="ed-section">
            <h3>Kiemelt jelvények <em>${card.featured.length} / ${FEATURED_MAX}</em></h3>
            ${earned.length
              ? html`<div class="feature-row">${earned.map((id) => {
                  const on = card.featured.includes(id);
                  return html`<button type="button" key=${id} class=${`feature${on ? ' on' : ''}`} aria-pressed=${on}
                    disabled=${!on && card.featured.length >= FEATURED_MAX} onClick=${() => toggleFeatured(id)}>
                    <${Medal} id=${id} size=${40} label=${false} /><span>${BADGES.find((b) => b.id === id).name}</span></button>`;
                })}</div>`
              : html`<p class="hint">Még nincs jelvényed. Írj egy üzenetet, és megjön az első.</p>`}
          </section>

          <section class="ed-section">
            <h3>Gyűjtemény <em>${earned.length} / ${BADGES.length}</em></h3>
            <ul class="collection">
              ${BADGES.map((b) => {
                const got = earned.includes(b.id);
                const prog = got ? null : badgeProgress(b, myStats);
                return html`
                  <li key=${b.id} class=${got ? 'got' : ''}>
                    <${Medal} id=${b.id} size=${36} locked=${!got} label=${false} />
                    <div>
                      <strong>${b.name}</strong> <span class=${`pc-rarity r-${b.rarity}`}>${RARITY_NAME[b.rarity]}</span>
                      <p>${b.desc}</p>
                      ${prog && html`<span class="progress" style=${`--p:${prog.have / prog.need}`}
                        aria-label=${`${prog.have} / ${prog.need}`}><i></i><b>${prog.have} / ${prog.need}</b></span>`}
                    </div>
                  </li>`;
              })}
            </ul>
          </section>

          ${!urgent && html`<${Password} />`}
        </div>

        <aside class="editor-preview" aria-label="Előnézet">
          <${ProfileCard} data=${previewData} />
          ${error && html`<p class="message" role="alert">${error}</p>`}
          ${saved && html`<p class="message ok" role="status">Elmentve. Mostantól mindenki így lát.</p>`}
          <div class="modal-actions">
            <button type="button" class="linklike" onClick=${signOut}>Kijelentkezés</button>
            <button type="submit" class="submit" disabled=${busy}>${busy ? 'Mentés…' : 'Mentés'}</button>
          </div>
        </aside>
      </form>
    </${Modal}>`;
}
